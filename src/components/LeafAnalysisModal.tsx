import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  analyzeLeafPhoto,
  DAILY_LEAF_ANALYSIS_LIMIT,
  getRemainingDailyAnalyses,
  LEAF_DISCLAIMER,
  pickLeafImage,
} from '../services/leafAnalysisService';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { type LeafAnalysisResult } from '../types/plant';
import { aiMode } from '../utils/env';
import { AppButton } from './AppButton';

interface LeafAnalysisModalProps {
  visible: boolean;
  uid: string;
  plantId: string;
  speciesId: string;
  speciesName: string;
  nickname: string;
  onClose: () => void;
}

export function LeafAnalysisModal({
  visible,
  uid,
  plantId,
  speciesId,
  speciesName,
  nickname,
  onClose,
}: LeafAnalysisModalProps) {
  const colors = useThemeColors();
  const [remaining, setRemaining] = useState(DAILY_LEAF_ANALYSIS_LIMIT);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<LeafAnalysisResult | null>(null);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    getRemainingDailyAnalyses(uid).then((count) => {
      if (!cancelled) setRemaining(count);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, uid]);

  const handleClose = () => {
    setErrorMessage(null);
    onClose();
  };

  const handlePickAndAnalyze = async (source: 'camera' | 'gallery') => {
    setErrorMessage(null);
    try {
      const uri = await pickLeafImage(source);
      if (!uri) return;
      setImageUri(uri);
      setResult(null);
      setIsAnalyzing(true);

      const analysis = await analyzeLeafPhoto({
        uid,
        plantId,
        speciesId,
        speciesName,
        nickname,
        imageUri: uri,
      });
      setResult(analysis);
      const nextCount = await getRemainingDailyAnalyses(uid);
      setRemaining(nextCount);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Yaprak analizi sırasında bir hata oluştu.';
      setErrorMessage(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const isDemoMode = aiMode === 'mock' || Boolean(result?.isDemo);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <View style={styles.header}>
          <Pressable
            onPress={handleClose}
            style={[styles.iconBtn, { backgroundColor: colors.card }]}
            accessibilityRole="button"
            accessibilityLabel="Yaprak analizini kapat"
          >
            <Ionicons name="close" size={22} color={colors.ink} />
          </Pressable>
          <View style={styles.headerTitleWrap}>
            <Text style={[styles.headerTitle, { color: colors.ink }]}>
              Yaprak Analizi
            </Text>
            {isDemoMode ? (
              <View
                style={[styles.demoBadge, { backgroundColor: colors.warningBg }]}
              >
                <Text
                  style={[styles.demoBadgeText, { color: colors.warningInk }]}
                >
                  Demo
                </Text>
              </View>
            ) : null}
          </View>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text style={[styles.plantTitle, { color: colors.ink }]}>
              {nickname}
            </Text>
            <Text style={[styles.plantSub, { color: colors.muted }]}>
              {speciesName} • Kalan günlük hak: {remaining}/
              {DAILY_LEAF_ANALYSIS_LIMIT}
            </Text>
            <Text style={[styles.helperText, { color: colors.muted }]}>
              Yaprağın net bir fotoğrafını çek veya galeriden seç. Fotoğraf
              gönderilmeden önce küçültülür ve analiz sonrası ham istek silinir.
            </Text>

            <View style={styles.pickRow}>
              <AppButton
                label="Kamera"
                onPress={() => void handlePickAndAnalyze('camera')}
                disabled={isAnalyzing || remaining <= 0}
                style={styles.flex}
              />
              <AppButton
                label="Galeri"
                variant="ghost"
                onPress={() => void handlePickAndAnalyze('gallery')}
                disabled={isAnalyzing || remaining <= 0}
                style={styles.flex}
              />
            </View>
          </View>

          {imageUri ? (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <Image
                source={{ uri: imageUri }}
                style={styles.previewImage}
                resizeMode="cover"
                accessibilityLabel="Seçilen yaprak fotoğrafı"
              />
            </View>
          ) : null}

          {isAnalyzing ? (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="large" color={colors.leaf} />
                <Text style={[styles.loadingText, { color: colors.ink }]}>
                  Yaprak inceleniyor...
                </Text>
              </View>
            </View>
          ) : null}

          {errorMessage ? (
            <View
              style={[styles.alertCard, { backgroundColor: colors.dangerBg }]}
            >
              <Ionicons
                name="alert-circle-outline"
                size={20}
                color={colors.danger}
              />
              <Text style={[styles.alertText, { color: colors.danger }]}>
                {errorMessage}
              </Text>
            </View>
          ) : null}

          {result ? (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <View style={styles.resultHeader}>
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                  Analiz Özeti
                </Text>
                {result.isDemo ? (
                  <View
                    style={[
                      styles.demoBadge,
                      { backgroundColor: colors.warningBg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.demoBadgeText,
                        { color: colors.warningInk },
                      ]}
                    >
                      Demo
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text style={[styles.summaryText, { color: colors.ink }]}>
                {result.summary}
              </Text>

              {result.detectedSpecies ||
              result.temperatureRange ||
              result.humidityRange ||
              result.lightNeed ? (
                <View style={styles.envBlock}>
                  {result.detectedSpecies ? (
                    <Text style={[styles.envLine, { color: colors.ink }]}>
                      Benzediği tür: {result.detectedSpecies}
                    </Text>
                  ) : null}
                  {result.temperatureRange ? (
                    <Text style={[styles.envLine, { color: colors.muted }]}>
                      Ortam sıcaklığı: {result.temperatureRange}
                    </Text>
                  ) : null}
                  {result.humidityRange ? (
                    <Text style={[styles.envLine, { color: colors.muted }]}>
                      Ortam nemi: {result.humidityRange}
                    </Text>
                  ) : null}
                  {result.lightNeed ? (
                    <Text style={[styles.envLine, { color: colors.muted }]}>
                      Işık: {result.lightNeed}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {result.observations.length > 0 ? (
                <View style={styles.listBlock}>
                  <Text style={[styles.subHeading, { color: colors.ink }]}>
                    Gözlemler
                  </Text>
                  {result.observations.map((item, idx) => (
                    <Text
                      key={`obs-${idx}`}
                      style={[styles.bulletText, { color: colors.muted }]}
                    >
                      • {item}
                    </Text>
                  ))}
                </View>
              ) : null}

              {result.suggestions.length > 0 ? (
                <View style={styles.listBlock}>
                  <Text style={[styles.subHeading, { color: colors.ink }]}>
                    Bakım Önerileri
                  </Text>
                  {result.suggestions.map((item, idx) => (
                    <Text
                      key={`sug-${idx}`}
                      style={[styles.bulletText, { color: colors.muted }]}
                    >
                      • {item}
                    </Text>
                  ))}
                </View>
              ) : null}

              <View
                style={[
                  styles.disclaimerBox,
                  { backgroundColor: colors.warningBg },
                ]}
              >
                <Ionicons
                  name="information-circle-outline"
                  size={18}
                  color={colors.warningInk}
                />
                <Text
                  style={[styles.disclaimerText, { color: colors.warningInk }]}
                >
                  {result.disclaimer || LEAF_DISCLAIMER}
                </Text>
              </View>
            </View>
          ) : (
            <View
              style={[
                styles.disclaimerBox,
                { backgroundColor: colors.warningBg },
              ]}
            >
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={colors.warningInk}
              />
              <Text
                style={[styles.disclaimerText, { color: colors.warningInk }]}
              >
                {LEAF_DISCLAIMER}
              </Text>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1, flexShrink: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  headerTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
  },
  headerSpacer: { width: 44 },
  demoBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  demoBadgeText: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
  },
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  card: { borderRadius: 24, padding: 18, gap: 10 },
  plantTitle: { fontFamily: fonts.heading, fontSize: 20 },
  plantSub: { fontFamily: fonts.bodyMedium, fontSize: 13 },
  helperText: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  pickRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  previewImage: {
    width: '100%',
    height: 210,
    borderRadius: 16,
  },
  loadingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 10,
  },
  loadingText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 16,
  },
  alertText: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 13 },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: { fontFamily: fonts.heading, fontSize: 18 },
  summaryText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  envBlock: { gap: 3, marginTop: 2 },
  envLine: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
  listBlock: { gap: 4, marginTop: 4 },
  subHeading: { fontFamily: fonts.bodyBold, fontSize: 14 },
  bulletText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  disclaimerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    marginTop: 4,
  },
  disclaimerText: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    lineHeight: 18,
  },
});
