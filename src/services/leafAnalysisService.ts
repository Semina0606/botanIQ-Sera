import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { onValue, push, ref, remove, set } from 'firebase/database';
import { getSpeciesById, SPECIES_LIST } from '../data/speciesGuide';
import {
  type LeafAnalysisResult,
  leafAnalysisResultSchema,
  type PlantHealthStatus,
  plantHealthStatusSchema,
  type ScanFocusMode,
} from '../types/plant';
import { aiMode } from '../utils/env';
import { getFirebaseDb } from './firebase';

export const DAILY_LEAF_ANALYSIS_LIMIT = 5;
export const LEAF_DISCLAIMER =
  'Bu analiz bilgilendirme amaçlıdır, kesin teşhis değildir.';
const MAX_IMAGE_BASE64_LENGTH = 380_000;
const GATEWAY_TIMEOUT_MS = 45_000;
const MAX_RECENT_SCANS = 6;

export interface PickedLeafAsset {
  uri: string;
  width: number;
  height: number;
}

interface SpeciesExtraProfile {
  scientificName: string;
  temp: string;
  humidity: string;
}

const SPECIES_EXTRA_PROFILES: Record<string, SpeciesExtraProfile> = {
  feslegen: {
    scientificName: 'Ocimum basilicum',
    temp: '18–28 °C',
    humidity: '%45–65',
  },
  domates: {
    scientificName: 'Solanum lycopersicum',
    temp: '20–27 °C',
    humidity: '%50–70',
  },
  biber: {
    scientificName: 'Capsicum annuum',
    temp: '20–28 °C',
    humidity: '%50–65',
  },
  cilek: {
    scientificName: 'Fragaria × ananassa',
    temp: '15–24 °C',
    humidity: '%55–70',
  },
  nane: {
    scientificName: 'Mentha spicata',
    temp: '16–25 °C',
    humidity: '%50–70',
  },
  monstera: {
    scientificName: 'Monstera deliciosa',
    temp: '18–27 °C',
    humidity: '%55–75',
  },
  pothos: {
    scientificName: 'Epipremnum aureum',
    temp: '18–26 °C',
    humidity: '%45–65',
  },
  baris: {
    scientificName: 'Spathiphyllum wallisii',
    temp: '18–25 °C',
    humidity: '%55–75',
  },
  pasa: {
    scientificName: 'Dracaena trifasciata',
    temp: '16–28 °C',
    humidity: '%30–50',
  },
  aloe: {
    scientificName: 'Aloe barbadensis miller',
    temp: '18–29 °C',
    humidity: '%25–45',
  },
  kaktus: {
    scientificName: 'Cactaceae',
    temp: '18–32 °C',
    humidity: '%20–40',
  },
  orkide: {
    scientificName: 'Phalaenopsis',
    temp: '18–25 °C',
    humidity: '%55–75',
  },
};

function getTodayDateKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getUsageStorageKey(uid: string): string {
  return `botaniq:leaf-ai-usage:${uid}:${getTodayDateKey()}`;
}

function getRecentScansStorageKey(uid: string): string {
  return `botaniq:today-recent-scans:${uid}`;
}

export async function getRemainingDailyAnalyses(uid: string): Promise<number> {
  if (!uid) return 0;
  try {
    const raw = await AsyncStorage.getItem(getUsageStorageKey(uid));
    const used = raw ? Number.parseInt(raw, 10) : 0;
    const safeUsed = Number.isFinite(used) && used > 0 ? used : 0;
    return Math.max(0, DAILY_LEAF_ANALYSIS_LIMIT - safeUsed);
  } catch {
    return DAILY_LEAF_ANALYSIS_LIMIT;
  }
}

async function incrementDailyAnalysisUsage(uid: string): Promise<void> {
  if (!uid) return;
  try {
    const key = getUsageStorageKey(uid);
    const raw = await AsyncStorage.getItem(key);
    const used = raw ? Number.parseInt(raw, 10) : 0;
    const next = (Number.isFinite(used) && used > 0 ? used : 0) + 1;
    await AsyncStorage.setItem(key, String(next));
  } catch {
    // Usage counter failure should not crash the app.
  }
}

export async function getRecentTodayScans(
  uid: string
): Promise<LeafAnalysisResult[]> {
  if (!uid) return [];
  try {
    const raw = await AsyncStorage.getItem(getRecentScansStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const valid: LeafAnalysisResult[] = [];
    for (const item of parsed) {
      const check = leafAnalysisResultSchema.safeParse(item);
      if (check.success) {
        valid.push(check.data);
      }
    }
    return valid.slice(0, MAX_RECENT_SCANS);
  } catch {
    return [];
  }
}

export async function saveRecentTodayScan(
  uid: string,
  scan: LeafAnalysisResult
): Promise<LeafAnalysisResult[]> {
  if (!uid) return [scan];
  try {
    const existing = await getRecentTodayScans(uid);
    const next = [
      scan,
      ...existing.filter((item) => item.id !== scan.id),
    ].slice(0, MAX_RECENT_SCANS);
    await AsyncStorage.setItem(
      getRecentScansStorageKey(uid),
      JSON.stringify(next)
    );
    return next;
  } catch {
    return [scan];
  }
}

export async function removeRecentTodayScan(
  uid: string,
  scanId: string
): Promise<LeafAnalysisResult[]> {
  if (!uid) return [];
  try {
    const existing = await getRecentTodayScans(uid);
    const next = existing.filter((item) => item.id !== scanId);
    await AsyncStorage.setItem(
      getRecentScansStorageKey(uid),
      JSON.stringify(next)
    );
    return next;
  } catch {
    return [];
  }
}

export async function pickLeafImageAsset(
  source: 'camera' | 'gallery',
  focus: ScanFocusMode = 'full'
): Promise<PickedLeafAsset | null> {
  const aspect: [number, number] = focus === 'leaf_closeup' ? [1, 1] : [4, 3];

  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      throw new Error(
        'Kamera izni verilmedi. Ayarlardan kamera iznini açabilirsin.'
      );
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect,
      quality: 0.85,
    });
    const asset = result.assets?.[0];
    if (result.canceled || !asset?.uri) return null;
    return {
      uri: asset.uri,
      width: asset.width ?? 800,
      height: asset.height ?? 600,
    };
  }

  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new Error(
      'Galeri izni verilmedi. Ayarlardan fotoğraf erişimini açabilirsin.'
    );
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: 0.85,
  });
  const asset = result.assets?.[0];
  if (result.canceled || !asset?.uri) return null;
  return {
    uri: asset.uri,
    width: asset.width ?? 800,
    height: asset.height ?? 600,
  };
}

export async function pickLeafImage(
  source: 'camera' | 'gallery'
): Promise<string | null> {
  const asset = await pickLeafImageAsset(source, 'full');
  return asset ? asset.uri : null;
}

export async function compressLeafImageToBase64(uri: string): Promise<string> {
  const attempts: { width: number; compress: number }[] = [
    { width: 768, compress: 0.65 },
    { width: 560, compress: 0.5 },
    { width: 420, compress: 0.4 },
  ];

  for (const { width, compress } of attempts) {
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width } }],
      {
        compress,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      }
    );
    if (result.base64 && result.base64.length <= MAX_IMAGE_BASE64_LENGTH) {
      return result.base64;
    }
  }

  throw new Error(
    'Fotoğraf boyutu küçültülemedi. Lütfen daha sade veya yakın bir yaprak fotoğrafı seç.'
  );
}

function hashSignature(input: string): number {
  let hash = 0;
  const sample = input.slice(0, 512);
  for (let i = 0; i < sample.length; i += 1) {
    hash = (hash * 31 + sample.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function resolveMatchedSpeciesByName(
  detectedSpecies?: string,
  explicitMatchedId?: string
): string | undefined {
  if (explicitMatchedId && getSpeciesById(explicitMatchedId)) {
    return explicitMatchedId;
  }
  if (!detectedSpecies) return undefined;
  const norm = detectedSpecies.toLowerCase();
  const found = SPECIES_LIST.find((s) => {
    const name = s.ad.toLowerCase();
    return norm.includes(name) || name.includes(norm) || norm.includes(s.id);
  });
  return found?.id;
}

function buildMockAnalysis(params: {
  plantId?: string;
  speciesId?: string;
  nickname: string;
  speciesName: string;
  base64Signature: string;
  scanFocus: ScanFocusMode;
  isLowResolution: boolean;
  imageUri?: string;
}): LeafAnalysisResult {
  const {
    plantId,
    speciesId,
    nickname,
    speciesName,
    base64Signature,
    scanFocus,
    isLowResolution,
    imageUri,
  } = params;

  const hash = hashSignature(base64Signature || `${Date.now()}`);
  const preferredPool = [
    'monstera',
    'pothos',
    'baris',
    'pasa',
    'feslegen',
    'orkide',
    'aloe',
    'nane',
  ];
  const pickedSpeciesId =
    speciesId && getSpeciesById(speciesId)
      ? speciesId
      : preferredPool[hash % preferredPool.length];

  const matched = getSpeciesById(pickedSpeciesId) ?? SPECIES_LIST[0];
  const extra = SPECIES_EXTRA_PROFILES[matched.id] ?? {
    scientificName: 'Plantae',
    temp: '18–26 °C',
    humidity: '%45–65',
  };

  const resolvedName =
    speciesId && speciesName && speciesName !== 'Özel bitki'
      ? speciesName
      : matched.ad;
  const label = nickname ? `${nickname} (${resolvedName})` : resolvedName;

  type HealthScenario = {
    status: PlantHealthStatus;
    score: number;
    headline: string;
    summary: string;
    diseaseFindings: string[];
    extraSuggestion: string;
    needsCloseUp: boolean;
    promptMsg?: string;
  };

  const scenarios: HealthScenario[] = [
    {
      status: 'healthy',
      score: 91,
      headline: 'Sağlıklı ve canlı görünüyor',
      summary: `${label} genel olarak sağlıklı durumda. Yaprak dokusu diri ve renk dağılımı dengeli; belirgin bir hastalık izine rastlanmadı.`,
      diseaseFindings: [
        'Mantar kaynaklı halkalı siyah/kahverengi leke görülmedi.',
        'Yaprak yüzeyinde unlu bit veya ağ dokusu izine rastlanmadı.',
        `Az su belirtisi ("${matched.azSuBelirtisi.toLowerCase()}") şu an baskın değil.`,
      ],
      extraSuggestion:
        'Ayda bir yaprak yüzeyindeki tozu nemli yumuşak bir bezle silerek fotosentezi destekle.',
      needsCloseUp: scanFocus === 'full',
      promptMsg:
        scanFocus === 'full'
          ? 'Genel görünüm sağlıklı! Yaprak altında gizli zararlı veya erken leke kontrolü yapmak istersen tek bir yaprağı yakından çekip gönderebilirsin.'
          : undefined,
    },
    {
      status: 'attention',
      score: 72,
      headline: 'Hafif nem / sulama stresi belirtisi',
      summary: `${label} üzerinde ölümcül bir hastalık görünmüyor ancak yaprak kenarlarında hafif kuruluk ve nem dengesizliği kaynaklı stres işaretleri seçiliyor.`,
      diseaseFindings: [
        'Yaprak uçlarında düşük ortam nemi veya düzensiz sulama kaynaklı hafif kuruma.',
        `Fazla su riskine dikkat: bu türde fazla suda "${matched.fazlaSuBelirtisi.toLowerCase()}" görülür.`,
        'Aktif küf veya yayılan bakteriyel çürüme odağı saptanmadı.',
      ],
      extraSuggestion:
        'Saksı tabağında biriken fazla suyu sulamadan 15 dakika sonra mutlaka boşalt.',
      needsCloseUp: true,
      promptMsg:
        'Uçlardaki kurumanın mantar lekesi mi yoksa sadece kuru hava kaynaklı mı olduğunu daha net ayırt etmek için etkilenen yaprağı 15–20 cm mesafeden çekip gönder.',
    },
    {
      status: 'sick',
      score: 48,
      headline: 'Yaprakta hastalık veya zararlı belirtisi olabilir',
      summary: `${label} yaprak dokusunda renk açılması (kloroz) ve noktasal leke/stres bulguları dikkat çekiyor. Erken müdahale ile toparlanabilir.`,
      diseaseFindings: [
        'Yaprak dokusunda sararma / bölgesel renk kaybı (aşırı sulama veya kök havasızlığı şüphesi).',
        'Noktasal leke görünümü: yaprak ıslak kalıyorsa mantar riski oluşturabilir.',
        'Yaprak alt yüzeyinde küçük zararlı (örümcek akarı / yaprak biti) kontrolü önerilir.',
      ],
      extraSuggestion:
        'Sorunlu bitkiyi tedbir amaçlı diğer saksılardan biraz ayır, yapraklara su püskürtmeyi durdur ve hava akışı sağla.',
      needsCloseUp: scanFocus === 'full' || isLowResolution,
      promptMsg:
        'Hastalık belirtisini daha net incelemek için en çok sararan veya lekeli olan tek bir yaprağın üst ve alt yüzeyini gün ışığında yakından çekip gönder.',
    },
  ];

  let chosen = scenarios[hash % scenarios.length];

  if (isLowResolution) {
    chosen = {
      status: 'unclear',
      score: 60,
      headline: 'Fotoğraf uzak veya düşük çözünürlüklü',
      summary: `Fotoğraf ${label} türüne benziyor ancak yaprak dokusu hastalık kontrolü için yeterince net seçilemiyor.`,
      diseaseFindings: [
        'Görüntü çözünürlüğü küçük lekeleri ve yaprak damarlarını incelemek için yetersiz.',
        'Bitkinin yaprağını yakından çekip gönderdiğinde hastalık/stres kontrolü çok daha doğru çalışır.',
      ],
      extraSuggestion:
        'Flaş açmadan pencere kenarında doğal gün ışığında tek yaprağa odaklanarak tekrar çek.',
      needsCloseUp: true,
      promptMsg:
        'Hasta mı değil mi net kontrol edebilmemiz için lütfen bitkinin yaprağını yakından çekip gönder.',
    };
  }

  return {
    id: `demo-${Date.now()}`,
    plantId,
    detectedSpecies: resolvedName,
    scientificName: extra.scientificName,
    matchedSpeciesId: matched.id,
    temperatureRange: extra.temp,
    humidityRange: extra.humidity,
    lightNeed: matched.isik,
    wateringIntervalHint: `${matched.aralikGun} günde bir kontrol`,
    soilTip: matched.kontrol,
    petWarning: matched.evcilUyari,
    healthStatus: chosen.status,
    healthScore: chosen.score,
    healthHeadline: chosen.headline,
    diseaseFindings: chosen.diseaseFindings,
    needsLeafCloseUp: chosen.needsCloseUp,
    leafPromptMessage: chosen.promptMsg,
    scanFocus,
    imageUri,
    summary: chosen.summary,
    observations: [
      `Yaprak formu ve damar yapısı ${resolvedName} (${extra.scientificName}) ile uyumlu.`,
      `İdeal ışık beklentisi: ${matched.isik}.`,
      `Az su uyarısı: ${matched.azSuBelirtisi} • Fazla su uyarısı: ${matched.fazlaSuBelirtisi}.`,
    ],
    suggestions: [
      `Toprak kontrolü: ${matched.kontrol}.`,
      `Ortam sıcaklığını ${extra.temp} ve nemi ${extra.humidity} aralığında tutmaya özen göster.`,
      `Işık konumu: ${matched.isik} alan bir noktaya yerleştir.`,
      chosen.extraSuggestion,
    ],
    disclaimer: LEAF_DISCLAIMER,
    isDemo: true,
    createdAt: Date.now(),
  };
}

function optionalStr(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

function enrichResultWithSpeciesGuide(
  result: LeafAnalysisResult,
  fallbackSpeciesId?: string
): LeafAnalysisResult {
  const matchedId = resolveMatchedSpeciesByName(
    result.detectedSpecies,
    result.matchedSpeciesId ?? fallbackSpeciesId
  );
  const guide = matchedId ? getSpeciesById(matchedId) : null;
  const extra = matchedId ? SPECIES_EXTRA_PROFILES[matchedId] : undefined;

  return {
    ...result,
    matchedSpeciesId: matchedId ?? result.matchedSpeciesId,
    scientificName: result.scientificName ?? extra?.scientificName,
    temperatureRange: result.temperatureRange ?? extra?.temp,
    humidityRange: result.humidityRange ?? extra?.humidity,
    lightNeed: result.lightNeed ?? guide?.isik,
    wateringIntervalHint:
      result.wateringIntervalHint ??
      (guide ? `${guide.aralikGun} günde bir kontrol` : undefined),
    soilTip: result.soilTip ?? guide?.kontrol,
    petWarning:
      result.petWarning !== undefined ? result.petWarning : guide?.evcilUyari,
    healthStatus: result.healthStatus ?? 'healthy',
    healthHeadline:
      result.healthHeadline ??
      (result.healthStatus === 'sick'
        ? 'Hastalık veya stres belirtisi olabilir'
        : result.healthStatus === 'attention'
          ? 'Hafif bakım desteği gerekiyor'
          : result.healthStatus === 'unclear'
            ? 'Yaprağı daha yakından çekip gönder'
            : 'Genel görünüm sağlıklı'),
  };
}

async function submitGatewayRequest(params: {
  uid: string;
  plantId?: string;
  speciesId?: string;
  nickname?: string;
  base64Image: string;
  mode: 'leaf' | 'identify';
  scanFocus?: ScanFocusMode;
  imageUri?: string;
}): Promise<LeafAnalysisResult> {
  const {
    uid,
    plantId,
    speciesId,
    nickname,
    base64Image,
    mode,
    scanFocus = 'full',
    imageUri,
  } = params;
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firebase bağlantısı yapılandırılmamış.');
  }

  const requestsRef = ref(db, `aiRequests/${uid}`);
  const newReqRef = push(requestsRef);
  const requestId = newReqRef.key;
  if (!requestId) {
    throw new Error('Analiz isteği oluşturulamadı.');
  }

  await set(newReqRef, {
    image: base64Image,
    mode,
    scanFocus,
    plantId: plantId ?? null,
    speciesId: speciesId ?? '',
    nickname: nickname ?? '',
    createdAt: Date.now(),
  });

  const resultRef = ref(db, `aiResults/${uid}/${requestId}`);

  try {
    const result = await new Promise<LeafAnalysisResult>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        unsubscribe();
        reject(
          new Error(
            'Analiz yanıtı zaman aşımına uğradı. Python gateway çalışıyor mu kontrol et.'
          )
        );
      }, GATEWAY_TIMEOUT_MS);

      const unsubscribe = onValue(
        resultRef,
        (snapshot) => {
          if (!snapshot.exists() || settled) return;
          const raw = snapshot.val() as Record<string, unknown> | null;
          if (!raw) return;

          if (typeof raw.error === 'string' && raw.error.trim()) {
            settled = true;
            clearTimeout(timer);
            unsubscribe();
            reject(new Error(raw.error.trim()));
            return;
          }

          const parsedHealth = plantHealthStatusSchema.safeParse(
            raw.healthStatus
          );
          const rawScore =
            typeof raw.healthScore === 'number' &&
            Number.isFinite(raw.healthScore)
              ? Math.max(0, Math.min(100, Math.round(raw.healthScore)))
              : undefined;

          const parsed = leafAnalysisResultSchema.safeParse({
            id: requestId,
            plantId,
            detectedSpecies: optionalStr(raw.detectedSpecies),
            scientificName: optionalStr(raw.scientificName),
            matchedSpeciesId: optionalStr(raw.matchedSpeciesId),
            temperatureRange: optionalStr(raw.temperatureRange),
            humidityRange: optionalStr(raw.humidityRange),
            lightNeed: optionalStr(raw.lightNeed),
            wateringIntervalHint: optionalStr(raw.wateringIntervalHint),
            soilTip: optionalStr(raw.soilTip),
            petWarning: optionalStr(raw.petWarning) ?? null,
            healthStatus: parsedHealth.success ? parsedHealth.data : undefined,
            healthScore: rawScore,
            healthHeadline: optionalStr(raw.healthHeadline),
            diseaseFindings: Array.isArray(raw.diseaseFindings)
              ? raw.diseaseFindings.filter(
                  (x): x is string => typeof x === 'string' && x.trim().length > 0
                )
              : [],
            needsLeafCloseUp: Boolean(raw.needsLeafCloseUp),
            leafPromptMessage: optionalStr(raw.leafPromptMessage),
            scanFocus,
            imageUri,
            summary: raw.summary,
            observations: Array.isArray(raw.observations)
              ? raw.observations
              : [],
            suggestions: Array.isArray(raw.suggestions) ? raw.suggestions : [],
            disclaimer:
              typeof raw.disclaimer === 'string' && raw.disclaimer.trim()
                ? raw.disclaimer
                : LEAF_DISCLAIMER,
            isDemo: Boolean(raw.isDemo),
            createdAt:
              typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
          });

          if (parsed.success) {
            settled = true;
            clearTimeout(timer);
            unsubscribe();
            resolve(enrichResultWithSpeciesGuide(parsed.data, speciesId));
          }
        },
        (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          unsubscribe();
          reject(err);
        }
      );
    });

    await incrementDailyAnalysisUsage(uid);
    return result;
  } catch (err) {
    try {
      await remove(newReqRef);
    } catch {
      // Ignore cleanup failure (may already be deleted by gateway).
    }
    throw err;
  }
}

export async function analyzeTodayPlantPhoto(params: {
  uid: string;
  imageUri: string;
  imageWidth?: number;
  imageHeight?: number;
  plantId?: string;
  speciesId?: string;
  speciesName?: string;
  nickname?: string;
  scanFocus?: ScanFocusMode;
}): Promise<LeafAnalysisResult> {
  const {
    uid,
    imageUri,
    imageWidth,
    imageHeight,
    plantId,
    speciesId,
    speciesName = '',
    nickname = '',
    scanFocus = 'full',
  } = params;

  const remaining = await getRemainingDailyAnalyses(uid);
  if (remaining <= 0) {
    throw new Error(
      `Günlük analiz limitine (${DAILY_LEAF_ANALYSIS_LIMIT}) ulaştın. Yarın tekrar deneyebilirsin.`
    );
  }

  const isLowResolution =
    (typeof imageWidth === 'number' && imageWidth > 0 && imageWidth < 420) ||
    (typeof imageHeight === 'number' && imageHeight > 0 && imageHeight < 420);

  const base64Image = await compressLeafImageToBase64(imageUri);

  let analysis: LeafAnalysisResult;
  if (aiMode === 'mock') {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await incrementDailyAnalysisUsage(uid);
    analysis = buildMockAnalysis({
      plantId,
      speciesId,
      nickname,
      speciesName,
      base64Signature: base64Image,
      scanFocus,
      isLowResolution,
      imageUri,
    });
  } else {
    analysis = await submitGatewayRequest({
      uid,
      plantId,
      speciesId,
      nickname,
      base64Image,
      mode: plantId ? 'leaf' : 'identify',
      scanFocus,
      imageUri,
    });

    if (isLowResolution && !analysis.needsLeafCloseUp) {
      analysis = {
        ...analysis,
        needsLeafCloseUp: true,
        leafPromptMessage:
          analysis.leafPromptMessage ??
          'Yüklenen fotoğraf düşük çözünürlüklü görünüyor. Daha net hastalık kontrolü için bitkinin yaprağını yakından çekip gönder.',
      };
    }
  }

  await saveRecentTodayScan(uid, analysis);
  return analysis;
}

export async function analyzeLeafPhoto(params: {
  uid: string;
  plantId: string;
  speciesId: string;
  speciesName: string;
  nickname: string;
  imageUri: string;
}): Promise<LeafAnalysisResult> {
  const { uid, plantId, speciesId, speciesName, nickname, imageUri } = params;

  const remaining = await getRemainingDailyAnalyses(uid);
  if (remaining <= 0) {
    throw new Error(
      `Günlük yaprak analizi limitine (${DAILY_LEAF_ANALYSIS_LIMIT}) ulaştın. Yarın tekrar deneyebilirsin.`
    );
  }

  const base64Image = await compressLeafImageToBase64(imageUri);

  if (aiMode === 'mock') {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await incrementDailyAnalysisUsage(uid);
    return buildMockAnalysis({
      plantId,
      speciesId,
      nickname,
      speciesName,
      base64Signature: base64Image,
      scanFocus: 'leaf_closeup',
      isLowResolution: false,
      imageUri,
    });
  }

  return submitGatewayRequest({
    uid,
    plantId,
    speciesId,
    nickname,
    base64Image,
    mode: 'leaf',
    scanFocus: 'leaf_closeup',
    imageUri,
  });
}

export async function identifyPlantFromPhoto(params: {
  uid: string;
  imageUri: string;
}): Promise<LeafAnalysisResult> {
  const { uid, imageUri } = params;

  const remaining = await getRemainingDailyAnalyses(uid);
  if (remaining <= 0) {
    throw new Error(
      `Günlük analiz limitine (${DAILY_LEAF_ANALYSIS_LIMIT}) ulaştın. Yarın tekrar deneyebilirsin.`
    );
  }

  const base64Image = await compressLeafImageToBase64(imageUri);

  if (aiMode === 'mock') {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await incrementDailyAnalysisUsage(uid);
    return buildMockAnalysis({
      nickname: '',
      speciesName: '',
      base64Signature: base64Image,
      scanFocus: 'full',
      isLowResolution: false,
      imageUri,
    });
  }

  return submitGatewayRequest({
    uid,
    base64Image,
    mode: 'identify',
    scanFocus: 'full',
    imageUri,
  });
}
