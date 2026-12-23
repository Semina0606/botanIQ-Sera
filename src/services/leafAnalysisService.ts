import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { onValue, push, ref, remove, set } from 'firebase/database';
import {
  type LeafAnalysisResult,
  leafAnalysisResultSchema,
} from '../types/plant';
import { aiMode } from '../utils/env';
import { getFirebaseDb } from './firebase';

export const DAILY_LEAF_ANALYSIS_LIMIT = 5;
export const LEAF_DISCLAIMER =
  'Bu analiz bilgilendirme amaçlıdır, kesin teşhis değildir.';
const MAX_IMAGE_BASE64_LENGTH = 380_000;
const GATEWAY_TIMEOUT_MS = 45_000;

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

export async function pickLeafImage(
  source: 'camera' | 'gallery'
): Promise<string | null> {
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
      aspect: [4, 3],
      quality: 0.85,
    });
    if (result.canceled || !result.assets[0]?.uri) return null;
    return result.assets[0].uri;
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
    aspect: [4, 3],
    quality: 0.85,
  });
  if (result.canceled || !result.assets[0]?.uri) return null;
  return result.assets[0].uri;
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

function buildMockAnalysis(
  plantId: string,
  nickname: string,
  speciesName: string
): LeafAnalysisResult {
  return {
    id: `demo-${Date.now()}`,
    plantId,
    summary: `${nickname} (${speciesName}) yaprağında genel görünüm dengeli; uçlarda hafif kuruluk veya ışık stresi olabileceği görülüyor.`,
    observations: [
      'Yaprak rengi genel olarak canlı yeşil tonda.',
      'Uç kısımlarda hafif kuruma veya düşük nem belirtisi olabilir.',
      'Belirgin mantar veya zararlı lekesi tespit edilmedi.',
    ],
    suggestions: [
      'Sulama öncesi toprağın üst 2-3 cm derinliğini parmağınla kontrol et.',
      'Bitkiyi doğrudan öğle güneşi yerine aydınlık dolaylı ışığa al.',
      'Yaprak tozunu nemli yumuşak bir bezle silerek ışık emilimini artır.',
    ],
    disclaimer: LEAF_DISCLAIMER,
    isDemo: true,
    createdAt: Date.now(),
  };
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

  // Resize & compress in both modes so the UX and size checks are always exercised.
  const base64Image = await compressLeafImageToBase64(imageUri);

  if (aiMode === 'mock') {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await incrementDailyAnalysisUsage(uid);
    return buildMockAnalysis(plantId, nickname, speciesName);
  }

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
    plantId,
    speciesId,
    nickname,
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

          const parsed = leafAnalysisResultSchema.safeParse({
            id: requestId,
            plantId,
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
            resolve(parsed.data);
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
    // Clean up raw request if gateway didn't consume it yet.
    try {
      await remove(newReqRef);
    } catch {
      // Ignore cleanup failure (may already be deleted by gateway).
    }
    throw err;
  }
}
