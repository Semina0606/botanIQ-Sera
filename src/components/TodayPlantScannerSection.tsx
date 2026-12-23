import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getSpeciesDisplayName } from '../data/speciesGuide';
import {
  analyzeTodayPlantPhoto,
  DAILY_LEAF_ANALYSIS_LIMIT,
  getRecentTodayScans,
  getRemainingDailyAnalyses,
  LEAF_DISCLAIMER,
  pickLeafImageAsset,
  removeRecentTodayScan,
} from '../services/leafAnalysisService';
import { type ThemeColors, useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';
import {
  type LeafAnalysisResult,
  type Plant,
  type PlantHealthStatus,
  type ScanFocusMode,
} from '../types/plant';
import { aiMode } from '../utils/env';
import { formatShortDate } from '../utils/plantSchedule';
import { AppButton } from './AppButton';

interface TodayPlantScannerSectionProps {
  uid: string;
  plants: Plant[];
  duePlants: Plant[];
  thirstyPlantIds?: string[];
  onAddPlantFromScan?: (speciesId: string | null) => void;
}

const LEAF_PHOTO_TIPS: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
}[] = [
  {
    icon: 'leaf-outline',
    title: 'Bitkinin yaprağını yakından çek gönder',
    body: 'Hasta mı değil mi daha doğru kontrol edebilmek için tüm odayı değil, tek bir yaprağı 15–20 cm mesafeden netleyerek çek.',
  },
  {
    icon: 'sunny-outline',
    title: 'Flaş yerine doğal gün ışığı kullan',
    body: 'Flaş parlaması yaprak üzerindeki hafif sararmaları ve mantar lekelerini gizleyebilir. Pencere kenarı ışığı en doğrusudur.',
  },
  {
    icon: 'search-outline',
    title: 'Lekeli veya kıvrılmış yaprağı seç',
    body: 'Bitkide sararan, beneklenen ya da ucu kuruyan bir yaprak varsa doğrudan o yaprağı çekip göndermen erken uyarı sağlar.',
  },
];

function getHealthVisuals(
  status: PlantHealthStatus | undefined,
  colors: ThemeColors
): {
  badgeLabel: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  accent: string;
  surface: string;
} {
  switch (status) {
    case 'sick':
      return {
        badgeLabel: 'Hastalık / Stres Belirtisi',
        icon: 'medkit-outline',
        accent: colors.danger,
        surface: colors.dangerBg,
      };
    case 'attention':
      return {
        badgeLabel: 'Bakım Desteği Gerekli',
        icon: 'alert-circle-outline',
        accent: colors.warningInk,
        surface: colors.warningBg,
      };
    case 'unclear':
      return {
        badgeLabel: 'Yaprağı Yakından Çek',
        icon: 'camera-reverse-outline',
        accent: colors.warningInk,
        surface: colors.warningBg,
      };
    case 'healthy':
    default:
      return {
        badgeLabel: 'Sağlıklı Görünüyor',
        icon: 'shield-checkmark-outline',
        accent: colors.leaf,
        surface: colors.waterSurface,
      };
  }
}

export function TodayPlantScannerSection({
  uid,
  plants,
  duePlants,
  thirstyPlantIds = [],
  onAddPlantFromScan,
}: TodayPlantScannerSectionProps) {
  const colors = useThemeColors();
  const [remaining, setRemaining] = useState(DAILY_LEAF_ANALYSIS_LIMIT);
  const [selectedTargetId, setSelectedTargetId] = useState<string>('unknown');
  const [scanFocus, setScanFocus] = useState<ScanFocusMode>('full');
  const [tipIndex, setTipIndex] = useState(0);

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<LeafAnalysisResult | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [recentScans, setRecentScans] = useState<LeafAnalysisResult[]>([]);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    void Promise.all([
      getRemainingDailyAnalyses(uid),
      getRecentTodayScans(uid),
    ]).then(([rem, recents]) => {
      if (cancelled) return;
      setRemaining(rem);
      setRecentScans(recents);
    });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const selectedPlant = useMemo(
    () => plants.find((p) => p.id === selectedTargetId) ?? null,
    [plants, selectedTargetId]
  );

  // Kontrollü bitki uyarısı: susamış veya kontrol zamanı gelmiş ilk bitki için yaprak fotoğrafı hatırlatması
  const priorityLeafCheckPlant = useMemo(() => {
    if (thirstyPlantIds.length > 0) {
      const found = plants.find((p) => thirstyPlantIds.includes(p.id));
      if (found) return found;
    }
    return duePlants[0] ?? null;
  }, [plants, duePlants, thirstyPlantIds]);

  const activeTip = LEAF_PHOTO_TIPS[tipIndex] ?? LEAF_PHOTO_TIPS[0];
  const isDemoMode = aiMode === 'mock' || Boolean(result?.isDemo);

  const triggerHaptic = () => {
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync().catch(() => undefined);
    }
  };

  const handleScan = async (
    source: 'camera' | 'gallery',
    overrideFocus?: ScanFocusMode,
    overridePlant?: Plant | null
  ) => {
    const effectiveFocus = overrideFocus ?? scanFocus;
    if (overrideFocus) {
      setScanFocus(overrideFocus);
    }
    const targetPlant =
      overridePlant !== undefined ? overridePlant : selectedPlant;
    if (overridePlant !== undefined) {
      setSelectedTargetId(overridePlant ? overridePlant.id : 'unknown');
    }

    setErrorMessage(null);
    triggerHaptic();

    try {
      const asset = await pickLeafImageAsset(source, effectiveFocus);
      if (!asset) return;

      setImageUri(asset.uri);
      setResult(null);
      setCheckedSteps({});
      setIsAnalyzing(true);

      const speciesName = targetPlant
        ? getSpeciesDisplayName(targetPlant.speciesId)
        : '';

      const analysis = await analyzeTodayPlantPhoto({
        uid,
        imageUri: asset.uri,
        imageWidth: asset.width,
        imageHeight: asset.height,
        plantId: targetPlant?.id,
        speciesId: targetPlant?.speciesId,
        speciesName,
        nickname: targetPlant?.nickname ?? '',
        scanFocus: effectiveFocus,
      });

      setResult(analysis);
      const [nextCount, updatedRecents] = await Promise.all([
        getRemainingDailyAnalyses(uid),
        getRecentTodayScans(uid),
      ]);
      setRemaining(nextCount);
      setRecentScans(updatedRecents);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Fotoğraf analizi sırasında bir hata oluştu.';
      setErrorMessage(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectRecent = (item: LeafAnalysisResult) => {
    triggerHaptic();
    setErrorMessage(null);
    setCheckedSteps({});
    setResult(item);
    setImageUri(item.imageUri ?? null);
    if (item.scanFocus) {
      setScanFocus(item.scanFocus);
    }
  };

  const handleDeleteRecent = async (scanId: string) => {
    triggerHaptic();
    const updated = await removeRecentTodayScan(uid, scanId);
    setRecentScans(updated);
    if (result?.id === scanId) {
      setResult(null);
      setImageUri(null);
    }
  };

  const healthVisual = getHealthVisuals(result?.healthStatus, colors);

  return (
    <View style={styles.wrapper}>
      <View style={styles.sectionHeadingRow}>
        <View style={styles.sectionTitleWrap}>
          <Ionicons name="camera" size={20} color={colors.leaf} />
          <Text style={[styles.sectionHeading, { color: colors.ink }]}>
            Bitki & Sağlık Kamerası
          </Text>
        </View>
        <View style={styles.badgesRow}>
          {isDemoMode ? (
            <View
              style={[styles.smallPill, { backgroundColor: colors.warningBg }]}
            >
              <Text
                style={[styles.smallPillText, { color: colors.warningInk }]}
              >
                Demo
              </Text>
            </View>
          ) : null}
          <View
            style={[
              styles.smallPill,
              { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
            ]}
          >
            <Text style={[styles.smallPillText, { color: colors.muted }]}>
              Hak: {remaining}/{DAILY_LEAF_ANALYSIS_LIMIT}
            </Text>
          </View>
        </View>
      </View>

      {priorityLeafCheckPlant && !result && !isAnalyzing ? (
        <View
          style={[
            styles.proactiveAlert,
            {
              backgroundColor: colors.warningBg,
              borderColor: colors.sun,
            },
          ]}
        >
          <View style={styles.proactiveHeader}>
            <Ionicons name="sparkles" size={18} color={colors.warningInk} />
            <Text
              style={[styles.proactiveTitle, { color: colors.warningInk }]}
            >
              {priorityLeafCheckPlant.nickname}: Yaprağını çek gönder!
            </Text>
          </View>
          <Text style={[styles.proactiveBody, { color: colors.ink }]}>
            Sulama/kontrol zamanı gelen bitkinin yaprağında sararma, leke veya
            hastalık belirtisi olup olmadığını hemen kontrol edebilirsin.
          </Text>
          <View style={styles.proactiveActions}>
            <Pressable
              onPress={() =>
                void handleScan('camera', 'leaf_closeup', priorityLeafCheckPlant)
              }
              disabled={isAnalyzing || remaining <= 0}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.proactiveBtn,
                {
                  backgroundColor: colors.leaf,
                  opacity:
                    isAnalyzing || remaining <= 0 ? 0.5 : pressed ? 0.85 : 1,
                },
              ]}
            >
              <Ionicons name="camera-outline" size={16} color={colors.onLeaf} />
              <Text
                style={[styles.proactiveBtnText, { color: colors.onLeaf }]}
              >
                Yaprağını Çek
              </Text>
            </Pressable>
            <Pressable
              onPress={() =>
                void handleScan('gallery', 'leaf_closeup', priorityLeafCheckPlant)
              }
              disabled={isAnalyzing || remaining <= 0}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.proactiveBtn,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                  opacity:
                    isAnalyzing || remaining <= 0 ? 0.5 : pressed ? 0.85 : 1,
                },
              ]}
            >
              <Ionicons name="image-outline" size={16} color={colors.ink} />
              <Text style={[styles.proactiveBtnText, { color: colors.ink }]}>
                Fotoğraf Seç
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <LinearGradient
        colors={
          colors.isDark
            ? [colors.card, '#183024']
            : [colors.card, colors.waterSurface]
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.scannerCard, { borderColor: colors.border }]}
      >
        <View style={styles.heroTopRow}>
          <View
            style={[styles.cameraBadge, { backgroundColor: colors.leaf }]}
          >
            <Ionicons name="scan-outline" size={24} color={colors.onLeaf} />
          </View>
          <View style={styles.flex}>
            <Text style={[styles.cardTitle, { color: colors.ink }]}>
              Hangi bitki? Hasta mı, sağlıklı mı?
            </Text>
            <Text style={[styles.cardSubtitle, { color: colors.muted }]}>
              Fotoğraf çek veya yükle; türünü, bakım özelliklerini ve yaprak
              sağlığını öğren.
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.tipBanner,
            { backgroundColor: colors.bg, borderColor: colors.border },
          ]}
        >
          <View style={styles.tipBannerRow}>
            <Ionicons name={activeTip.icon} size={18} color={colors.leaf} />
            <View style={styles.flex}>
              <Text style={[styles.tipBannerTitle, { color: colors.ink }]}>
                {activeTip.title}
              </Text>
              <Text style={[styles.tipBannerBody, { color: colors.muted }]}>
                {activeTip.body}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                triggerHaptic();
                setTipIndex((i) => (i + 1) % LEAF_PHOTO_TIPS.length);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Sonraki çekim ipucu"
              style={[styles.tipNextBtn, { borderColor: colors.border }]}
            >
              <Ionicons name="chevron-forward" size={16} color={colors.ink} />
            </Pressable>
          </View>
        </View>

        <View style={styles.groupBlock}>
          <Text style={[styles.groupLabel, { color: colors.muted }]}>
            Çekim odağı
          </Text>
          <View style={styles.modeSwitchRow}>
            {(
              [
                {
                  key: 'full',
                  icon: 'flower-outline',
                  label: 'Bitki Tanı & Bakım',
                },
                {
                  key: 'leaf_closeup',
                  icon: 'leaf-outline',
                  label: 'Yakın Yaprak (Hastalık)',
                },
              ] as const
            ).map((mode) => {
              const active = scanFocus === mode.key;
              return (
                <Pressable
                  key={mode.key}
                  onPress={() => {
                    triggerHaptic();
                    setScanFocus(mode.key);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.modeChip,
                    {
                      backgroundColor: active ? colors.leaf : colors.bg,
                      borderColor: active ? colors.leaf : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={mode.icon}
                    size={15}
                    color={active ? colors.onLeaf : colors.ink}
                  />
                  <Text
                    style={[
                      styles.modeChipText,
                      { color: active ? colors.onLeaf : colors.ink },
                    ]}
                    numberOfLines={1}
                  >
                    {mode.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {scanFocus === 'leaf_closeup' ? (
            <Text style={[styles.focusHint, { color: colors.leaf }]}>
              İpucu: Sorunlu yaprağı çerçeveye tek başına sığdırıp gönder.
            </Text>
          ) : null}
        </View>

        {plants.length > 0 ? (
          <View style={styles.groupBlock}>
            <Text style={[styles.groupLabel, { color: colors.muted }]}>
              İncelenen bitki
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              <Pressable
                onPress={() => {
                  triggerHaptic();
                  setSelectedTargetId('unknown');
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedTargetId === 'unknown' }}
                style={[
                  styles.targetChip,
                  {
                    backgroundColor:
                      selectedTargetId === 'unknown'
                        ? colors.waterSurface
                        : colors.bg,
                    borderColor:
                      selectedTargetId === 'unknown'
                        ? colors.water
                        : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="sparkles-outline"
                  size={14}
                  color={
                    selectedTargetId === 'unknown' ? colors.water : colors.muted
                  }
                />
                <Text
                  style={[
                    styles.targetChipText,
                    { color: colors.ink },
                  ]}
                >
                  Yeni / Bilinmeyen Bitki
                </Text>
              </Pressable>

              {plants.map((plant) => {
                const selected = selectedTargetId === plant.id;
                return (
                  <Pressable
                    key={plant.id}
                    onPress={() => {
                      triggerHaptic();
                      setSelectedTargetId(plant.id);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[
                      styles.targetChip,
                      {
                        backgroundColor: selected
                          ? colors.waterSurface
                          : colors.bg,
                        borderColor: selected ? colors.leaf : colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name="leaf"
                      size={13}
                      color={selected ? colors.leaf : colors.muted}
                    />
                    <Text
                      style={[styles.targetChipText, { color: colors.ink }]}
                      numberOfLines={1}
                    >
                      {plant.nickname}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.uploadRow}>
          <Pressable
            onPress={() => void handleScan('camera')}
            disabled={isAnalyzing || remaining <= 0}
            accessibilityRole="button"
            accessibilityLabel="Kamerayla fotoğraf çek"
            style={({ pressed }) => [
              styles.uploadActionBtn,
              {
                backgroundColor: colors.leaf,
                opacity:
                  isAnalyzing || remaining <= 0 ? 0.55 : pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons name="camera" size={20} color={colors.onLeaf} />
            <Text style={[styles.uploadActionText, { color: colors.onLeaf }]}>
              Kamerayla Çek
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void handleScan('gallery')}
            disabled={isAnalyzing || remaining <= 0}
            accessibilityRole="button"
            accessibilityLabel="Galeriden fotoğraf yükle"
            style={({ pressed }) => [
              styles.uploadActionBtn,
              {
                backgroundColor: colors.bg,
                borderColor: colors.border,
                borderWidth: 1,
                opacity:
                  isAnalyzing || remaining <= 0 ? 0.55 : pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons name="cloud-upload-outline" size={20} color={colors.ink} />
            <Text style={[styles.uploadActionText, { color: colors.ink }]}>
              Fotoğraf Yükle
            </Text>
          </Pressable>
        </View>

        {remaining <= 0 ? (
          <Text style={[styles.limitWarning, { color: colors.danger }]}>
            Günlük analiz hakkın ({DAILY_LEAF_ANALYSIS_LIMIT}) doldu. Yarın yeni
            fotoğraflar yükleyebilirsin.
          </Text>
        ) : null}
      </LinearGradient>

      {isAnalyzing ? (
        <View style={[styles.resultCard, { backgroundColor: colors.card }]}>
          {imageUri ? (
            <Image
              source={{ uri: imageUri }}
              style={styles.previewImage}
              resizeMode="cover"
            />
          ) : null}
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.leaf} />
            <Text style={[styles.loadingTitle, { color: colors.ink }]}>
              Fotoğraf inceleniyor...
            </Text>
            <Text style={[styles.loadingSub, { color: colors.muted }]}>
              Bitki türü, bakım özellikleri ve yaprak sağlığı kontrol ediliyor.
            </Text>
          </View>
        </View>
      ) : null}

      {errorMessage ? (
        <View
          style={[styles.errorBanner, { backgroundColor: colors.dangerBg }]}
        >
          <Ionicons
            name="alert-circle-outline"
            size={20}
            color={colors.danger}
          />
          <Text style={[styles.errorBannerText, { color: colors.danger }]}>
            {errorMessage}
          </Text>
        </View>
      ) : null}

      {result && !isAnalyzing ? (
        <View
          style={[
            styles.resultCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {imageUri ? (
            <View style={styles.previewWrap}>
              <Image
                source={{ uri: imageUri }}
                style={styles.previewImage}
                resizeMode="cover"
                accessibilityLabel="Analiz edilen bitki fotoğrafı"
              />
              <View
                style={[
                  styles.floatingHealthBadge,
                  { backgroundColor: healthVisual.surface },
                ]}
              >
                <Ionicons
                  name={healthVisual.icon}
                  size={15}
                  color={healthVisual.accent}
                />
                <Text
                  style={[
                    styles.floatingHealthText,
                    { color: healthVisual.accent },
                  ]}
                >
                  {healthVisual.badgeLabel}
                </Text>
              </View>
            </View>
          ) : null}

          {/* 1. Bitki Kimliği */}
          <View style={styles.speciesHeaderRow}>
            <View style={styles.flex}>
              <Text style={[styles.detectedLabel, { color: colors.muted }]}>
                Tahmini Bitki Türü
              </Text>
              <Text style={[styles.detectedTitle, { color: colors.ink }]}>
                {result.detectedSpecies ?? 'Ev Bitkisi'}
              </Text>
              {result.scientificName ? (
                <Text style={[styles.scientificText, { color: colors.muted }]}>
                  {result.scientificName}
                </Text>
              ) : null}
            </View>
            {onAddPlantFromScan && !result.plantId ? (
              <Pressable
                onPress={() =>
                  onAddPlantFromScan(result.matchedSpeciesId ?? null)
                }
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.addPlantMiniBtn,
                  {
                    backgroundColor: colors.leaf,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Ionicons name="add" size={16} color={colors.onLeaf} />
                <Text
                  style={[styles.addPlantMiniText, { color: colors.onLeaf }]}
                >
                  Bitkilerime ekle
                </Text>
              </Pressable>
            ) : null}
          </View>

          <Text style={[styles.summaryBody, { color: colors.ink }]}>
            {result.summary}
          </Text>

          {/* 2. Hasta mı Değil mi? (Sağlık Kontrolü Alanı) */}
          <View
            style={[
              styles.healthBox,
              {
                backgroundColor: healthVisual.surface,
                borderColor: healthVisual.accent,
              },
            ]}
          >
            <View style={styles.healthBoxHeader}>
              <View style={styles.healthTitleRow}>
                <Ionicons
                  name={healthVisual.icon}
                  size={20}
                  color={healthVisual.accent}
                />
                <Text
                  style={[styles.healthTitle, { color: healthVisual.accent }]}
                >
                  Sağlık Kontrolü: {healthVisual.badgeLabel}
                </Text>
              </View>
              {typeof result.healthScore === 'number' ? (
                <Text
                  style={[styles.healthScoreText, { color: healthVisual.accent }]}
                >
                  %{result.healthScore}
                </Text>
              ) : null}
            </View>

            {typeof result.healthScore === 'number' ? (
              <View
                style={[
                  styles.scoreTrack,
                  { backgroundColor: colors.card },
                ]}
              >
                <View
                  style={[
                    styles.scoreFill,
                    {
                      width: `${Math.max(8, Math.min(100, result.healthScore))}%`,
                      backgroundColor: healthVisual.accent,
                    },
                  ]}
                />
              </View>
            ) : null}

            {result.healthHeadline ? (
              <Text style={[styles.healthHeadline, { color: colors.ink }]}>
                {result.healthHeadline}
              </Text>
            ) : null}

            {result.diseaseFindings.length > 0 ? (
              <View style={styles.findingsList}>
                {result.diseaseFindings.map((finding, idx) => (
                  <View key={`finding-${idx}`} style={styles.findingRow}>
                    <Ionicons
                      name={
                        result.healthStatus === 'healthy'
                          ? 'checkmark-circle'
                          : 'ellipse'
                      }
                      size={result.healthStatus === 'healthy' ? 15 : 8}
                      color={healthVisual.accent}
                      style={styles.findingBulletIcon}
                    />
                    <Text style={[styles.findingText, { color: colors.ink }]}>
                      {finding}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          {/* Yaprağı Yakından Çek Gönder Uyarı Kartı */}
          {result.needsLeafCloseUp || result.leafPromptMessage ? (
            <View
              style={[
                styles.leafPromptBox,
                {
                  backgroundColor: colors.warningBg,
                  borderColor: colors.sun,
                },
              ]}
            >
              <View style={styles.leafPromptHeader}>
                <Ionicons
                  name="camera-outline"
                  size={19}
                  color={colors.warningInk}
                />
                <Text
                  style={[styles.leafPromptTitle, { color: colors.warningInk }]}
                >
                  Bitkinin yaprağını yakından çek gönder
                </Text>
              </View>
              <Text style={[styles.leafPromptBody, { color: colors.ink }]}>
                {result.leafPromptMessage ??
                  'Yaprak üzerindeki olası leke, sararma veya zararlı izlerini daha yakından kontrol etmek için tek bir yaprağı çekip gönderebilirsin.'}
              </Text>
              <View style={styles.leafPromptBtns}>
                <AppButton
                  label="Yaprağı Kamerayla Çek"
                  onPress={() => void handleScan('camera', 'leaf_closeup')}
                  disabled={isAnalyzing || remaining <= 0}
                  style={styles.flex}
                />
                <AppButton
                  label="Galeriden Seç"
                  variant="ghost"
                  onPress={() => void handleScan('gallery', 'leaf_closeup')}
                  disabled={isAnalyzing || remaining <= 0}
                  style={styles.flex}
                />
              </View>
            </View>
          ) : null}

          {/* 3. Bakım Özellikleri */}
          <View style={styles.blockSection}>
            <Text style={[styles.blockTitle, { color: colors.ink }]}>
              Bakım Özellikleri
            </Text>
            <View style={styles.traitsGrid}>
              {result.temperatureRange ? (
                <CareTraitCard
                  icon="thermometer-outline"
                  label="Ortam Sıcaklığı"
                  value={result.temperatureRange}
                />
              ) : null}
              {result.humidityRange ? (
                <CareTraitCard
                  icon="water-outline"
                  label="Ortam Nemi"
                  value={result.humidityRange}
                />
              ) : null}
              {result.lightNeed ? (
                <CareTraitCard
                  icon="sunny-outline"
                  label="Işık İhtiyacı"
                  value={result.lightNeed}
                />
              ) : null}
              {result.wateringIntervalHint ? (
                <CareTraitCard
                  icon="calendar-outline"
                  label="Sulama Sıklığı"
                  value={result.wateringIntervalHint}
                />
              ) : null}
            </View>

            {result.soilTip ? (
              <View
                style={[styles.extraCareRow, { backgroundColor: colors.bg }]}
              >
                <Ionicons
                  name="hand-left-outline"
                  size={18}
                  color={colors.leaf}
                />
                <View style={styles.flex}>
                  <Text
                    style={[styles.extraCareLabel, { color: colors.muted }]}
                  >
                    Toprak Kontrolü
                  </Text>
                  <Text style={[styles.extraCareValue, { color: colors.ink }]}>
                    {result.soilTip}
                  </Text>
                </View>
              </View>
            ) : null}

            {result.petWarning ? (
              <View
                style={[
                  styles.extraCareRow,
                  { backgroundColor: colors.dangerBg },
                ]}
              >
                <Ionicons name="paw-outline" size={18} color={colors.danger} />
                <View style={styles.flex}>
                  <Text
                    style={[styles.extraCareLabel, { color: colors.danger }]}
                  >
                    Evcil Hayvan Güvenliği
                  </Text>
                  <Text
                    style={[styles.extraCareValue, { color: colors.danger }]}
                  >
                    {result.petWarning}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>

          {/* 4. Etkileşimli Bakım Önerileri */}
          {result.suggestions.length > 0 ? (
            <View style={styles.blockSection}>
              <View style={styles.suggestionsHeader}>
                <Text style={[styles.blockTitle, { color: colors.ink }]}>
                  Bakım Önerileri
                </Text>
                <Text style={[styles.tapCheckHint, { color: colors.muted }]}>
                  Uyguladıklarını işaretle
                </Text>
              </View>
              {result.suggestions.map((suggestion, idx) => {
                const done = Boolean(checkedSteps[idx]);
                return (
                  <Pressable
                    key={`sug-${idx}`}
                    onPress={() => {
                      triggerHaptic();
                      setCheckedSteps((prev) => ({
                        ...prev,
                        [idx]: !prev[idx],
                      }));
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: done }}
                    style={[
                      styles.suggestionItem,
                      {
                        backgroundColor: done
                          ? colors.waterSurface
                          : colors.bg,
                        borderColor: done ? colors.leaf : colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={done ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={done ? colors.leaf : colors.muted}
                    />
                    <Text
                      style={[
                        styles.suggestionItemText,
                        {
                          color: done ? colors.muted : colors.ink,
                          textDecorationLine: done ? 'line-through' : 'none',
                        },
                      ]}
                    >
                      {suggestion}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {/* 5. Gözlemler */}
          {result.observations.length > 0 ? (
            <View style={styles.blockSection}>
              <Text style={[styles.blockTitle, { color: colors.ink }]}>
                Görsel Gözlemler
              </Text>
              {result.observations.map((obs, idx) => (
                <Text
                  key={`obs-${idx}`}
                  style={[styles.observationLine, { color: colors.muted }]}
                >
                  • {obs}
                </Text>
              ))}
            </View>
          ) : null}

          <View
            style={[
              styles.disclaimerRow,
              { backgroundColor: colors.bg, borderColor: colors.border },
            ]}
          >
            <Ionicons
              name="information-circle-outline"
              size={17}
              color={colors.muted}
            />
            <Text style={[styles.disclaimerText, { color: colors.muted }]}>
              {result.disclaimer || LEAF_DISCLAIMER}
            </Text>
          </View>
        </View>
      ) : null}

      {/* Son Taramalarım Geçmişi */}
      {recentScans.length > 0 ? (
        <View style={styles.recentSection}>
          <Text style={[styles.recentHeading, { color: colors.ink }]}>
            Son Kontrol Edilenler
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.recentScroll}
          >
            {recentScans.map((scan) => {
              const visual = getHealthVisuals(scan.healthStatus, colors);
              const isSelected = result?.id === scan.id;
              return (
                <Pressable
                  key={scan.id}
                  onPress={() => handleSelectRecent(scan)}
                  accessibilityRole="button"
                  style={[
                    styles.recentCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: isSelected ? colors.leaf : colors.border,
                    },
                  ]}
                >
                  <View style={styles.recentTopRow}>
                    {scan.imageUri ? (
                      <Image
                        source={{ uri: scan.imageUri }}
                        style={styles.recentThumb}
                      />
                    ) : (
                      <View
                        style={[
                          styles.recentThumbFallback,
                          { backgroundColor: colors.waterSurface },
                        ]}
                      >
                        <Ionicons name="leaf" size={18} color={colors.leaf} />
                      </View>
                    )}
                    <Pressable
                      onPress={() => void handleDeleteRecent(scan.id)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Kaydı sil"
                    >
                      <Ionicons
                        name="close-circle-outline"
                        size={18}
                        color={colors.muted}
                      />
                    </Pressable>
                  </View>
                  <Text
                    style={[styles.recentSpecies, { color: colors.ink }]}
                    numberOfLines={1}
                  >
                    {scan.detectedSpecies ?? 'Bitki Analizi'}
                  </Text>
                  <View
                    style={[
                      styles.recentHealthTag,
                      { backgroundColor: visual.surface },
                    ]}
                  >
                    <Ionicons
                      name={visual.icon}
                      size={12}
                      color={visual.accent}
                    />
                    <Text
                      style={[
                        styles.recentHealthText,
                        { color: visual.accent },
                      ]}
                      numberOfLines={1}
                    >
                      {visual.badgeLabel}
                    </Text>
                  </View>
                  <Text style={[styles.recentDate, { color: colors.muted }]}>
                    {formatShortDate(scan.createdAt)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

function CareTraitCard({
  icon,
  label,
  value,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: string;
}) {
  const colors = useThemeColors();
  return (
    <View style={[styles.traitCard, { backgroundColor: colors.bg }]}>
      <View style={styles.traitHead}>
        <Ionicons name={icon} size={15} color={colors.leaf} />
        <Text style={[styles.traitLabel, { color: colors.muted }]}>{label}</Text>
      </View>
      <Text style={[styles.traitValue, { color: colors.ink }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 6,
    gap: 12,
  },
  flex: {
    flex: 1,
    flexShrink: 1,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  sectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeading: {
    fontFamily: fonts.heading,
    fontSize: 20,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  smallPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  smallPillText: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
  },
  proactiveAlert: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 15,
    gap: 8,
  },
  proactiveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  proactiveTitle: {
    fontFamily: fonts.heading,
    fontSize: 15,
    flexShrink: 1,
  },
  proactiveBody: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
  },
  proactiveActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  proactiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 99,
    minHeight: 38,
  },
  proactiveBtnText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
  scannerCard: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cameraBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
    marginBottom: 2,
  },
  cardSubtitle: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
  },
  tipBanner: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  tipBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tipBannerTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    marginBottom: 2,
  },
  tipBannerBody: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
  },
  tipNextBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupBlock: {
    gap: 6,
  },
  groupLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  modeSwitchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    minHeight: 40,
  },
  modeChipText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    flexShrink: 1,
  },
  focusHint: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    marginTop: 2,
  },
  chipsScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  targetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
    minHeight: 36,
  },
  targetChipText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  uploadRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  uploadActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  uploadActionText: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
  },
  limitWarning: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    textAlign: 'center',
  },
  resultCard: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  previewWrap: {
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: 210,
    borderRadius: 18,
  },
  floatingHealthBadge: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
  },
  floatingHealthText: {
    fontFamily: fonts.bodyBold,
    fontSize: 12,
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  loadingTitle: {
    fontFamily: fonts.heading,
    fontSize: 17,
  },
  loadingSub: {
    fontFamily: fonts.body,
    fontSize: 13,
    textAlign: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    padding: 14,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    lineHeight: 18,
  },
  speciesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  detectedLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    marginBottom: 2,
  },
  detectedTitle: {
    fontFamily: fonts.heading,
    fontSize: 22,
  },
  scientificText: {
    fontFamily: fonts.bodyMedium,
    fontStyle: 'italic',
    fontSize: 13,
    marginTop: 1,
  },
  addPlantMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
    minHeight: 36,
  },
  addPlantMiniText: {
    fontFamily: fonts.bodyBold,
    fontSize: 12,
  },
  summaryBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
  },
  healthBox: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  healthBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  healthTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  healthTitle: {
    fontFamily: fonts.heading,
    fontSize: 15,
    flexShrink: 1,
  },
  healthScoreText: {
    fontFamily: fonts.headingBold,
    fontSize: 16,
  },
  scoreTrack: {
    height: 7,
    borderRadius: 99,
    overflow: 'hidden',
  },
  scoreFill: {
    height: '100%',
    borderRadius: 99,
  },
  healthHeadline: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    lineHeight: 19,
  },
  findingsList: {
    gap: 5,
    marginTop: 2,
  },
  findingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  findingBulletIcon: {
    marginTop: 4,
  },
  findingText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
  },
  leafPromptBox: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  leafPromptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  leafPromptTitle: {
    fontFamily: fonts.heading,
    fontSize: 15,
    flexShrink: 1,
  },
  leafPromptBody: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
  },
  leafPromptBtns: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  blockSection: {
    gap: 8,
  },
  blockTitle: {
    fontFamily: fonts.heading,
    fontSize: 17,
  },
  traitsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  traitCard: {
    flexGrow: 1,
    minWidth: '46%',
    borderRadius: 14,
    padding: 11,
    gap: 4,
  },
  traitHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  traitLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
  },
  traitValue: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
  extraCareRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 14,
    padding: 12,
  },
  extraCareLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    marginBottom: 2,
  },
  extraCareValue: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
  },
  suggestionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tapCheckHint: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  suggestionItemText: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    lineHeight: 19,
  },
  observationLine: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
  },
  disclaimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
  },
  disclaimerText: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    lineHeight: 17,
  },
  recentSection: {
    gap: 8,
    marginTop: 4,
  },
  recentHeading: {
    fontFamily: fonts.heading,
    fontSize: 16,
  },
  recentScroll: {
    gap: 10,
    paddingVertical: 2,
  },
  recentCard: {
    width: 152,
    borderRadius: 18,
    borderWidth: 1,
    padding: 11,
    gap: 6,
  },
  recentTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  recentThumb: {
    width: 48,
    height: 48,
    borderRadius: 12,
  },
  recentThumbFallback: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentSpecies: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
  recentHealthTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 99,
  },
  recentHealthText: {
    fontFamily: fonts.bodyBold,
    fontSize: 10,
    flexShrink: 1,
  },
  recentDate: {
    fontFamily: fonts.body,
    fontSize: 11,
  },
});
