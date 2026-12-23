import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getSpeciesById, getSpeciesDisplayName } from '../data/speciesGuide';
import { useAuthStore } from '../stores/useAuthStore';
import { usePlantStore } from '../stores/usePlantStore';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';
import {
  formatCheckStatusText,
  formatShortDate,
  getConsecutiveStillMoistCount,
  getDaysUntilCheck,
  getEffectiveIntervalDays,
  isWinterSeason,
} from '../utils/plantSchedule';
import {
  DEFAULT_MOISTURE_THRESHOLD,
  getSensorStatus,
} from '../utils/sensorStatus';
import { aiMode } from '../utils/env';
import { AppButton } from './AppButton';
import { AppInput } from './AppInput';
import { LeafAnalysisModal } from './LeafAnalysisModal';
import { PlantPot } from './PlantPot';
import { WaterRing } from './WaterRing';

interface PlantDetailModalProps {
  plantId: string | null;
  onClose: () => void;
}

export function PlantDetailModal({ plantId, onClose }: PlantDetailModalProps) {
  const colors = useThemeColors();
  const user = useAuthStore((s) => s.user);
  const plants = usePlantStore((s) => s.plants);
  const logsByPlant = usePlantStore((s) => s.logsByPlant);
  const sensorsByPlant = usePlantStore((s) => s.sensorsByPlant);
  const waterTriggers = usePlantStore((s) => s.waterTriggers);
  const isSaving = usePlantStore((s) => s.isSaving);
  const waterPlant = usePlantStore((s) => s.waterPlant);
  const snoozeStillMoist = usePlantStore((s) => s.snoozeStillMoist);
  const editPlant = usePlantStore((s) => s.editPlant);
  const deletePlant = usePlantStore((s) => s.deletePlant);

  const plant = plants.find((p) => p.id === plantId) ?? null;
  const logs = plant ? logsByPlant[plant.id] ?? [] : [];

  const [isEditing, setIsEditing] = useState(false);
  const [editNickname, setEditNickname] = useState('');
  const [editInterval, setEditInterval] = useState(7);
  const [editThreshold, setEditThreshold] = useState(DEFAULT_MOISTURE_THRESHOLD);
  const [isLeafModalOpen, setIsLeafModalOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!plantId) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, [plantId]);

  if (!plant) {
    return null;
  }

  const handleToggleEdit = () => {
    if (!isEditing) {
      setEditNickname(plant.nickname);
      setEditInterval(plant.intervalDays);
      setEditThreshold(plant.moistureThreshold ?? DEFAULT_MOISTURE_THRESHOLD);
    }
    setIsEditing((v) => !v);
  };

  const uid = user?.uid ?? '';
  const species = getSpeciesById(plant.speciesId);
  const speciesName = getSpeciesDisplayName(plant.speciesId);
  const daysLeft = getDaysUntilCheck(plant);
  const effectiveInterval = getEffectiveIntervalDays(plant.intervalDays);
  const isDue = daysLeft <= 0;
  const winter = isWinterSeason();
  const sensor = getSensorStatus(
    sensorsByPlant[plant.id],
    plant.moistureThreshold,
    nowMs
  );
  const consecutiveStillMoist = getConsecutiveStillMoistCount(logs);
  const showExtendSuggestion =
    consecutiveStillMoist >= 2 && plant.intervalDays < 60;

  const handleWater = async () => {
    if (!uid) return;
    await waterPlant(uid, plant.id);
  };

  const handleStillMoist = async () => {
    if (!uid) return;
    await snoozeStillMoist(uid, plant.id);
  };

  const handleExtendInterval = async () => {
    if (!uid || plant.intervalDays >= 60) return;
    await editPlant(uid, plant.id, { intervalDays: plant.intervalDays + 1 });
  };

  const handleSaveEdit = async () => {
    if (!uid) return;
    const trimmed = editNickname.trim();
    if (!trimmed) return;
    const ok = await editPlant(uid, plant.id, {
      nickname: trimmed,
      intervalDays: editInterval,
      moistureThreshold: editThreshold,
    });
    if (ok) {
      setIsEditing(false);
    }
  };

  const handleDelete = () => {
    if (!uid) return;
    Alert.alert(
      'Bitkiyi sil',
      `${plant.nickname} ve sulama geçmişi kalıcı olarak silinecek.`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: () => {
            void deletePlant(uid, plant.id).then((ok) => {
              if (ok) onClose();
            });
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={Boolean(plantId)}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Pressable
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Kapat"
            style={styles.headerBtn}
          >
            <Ionicons name="close" size={24} color={colors.ink} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.ink }]} numberOfLines={1}>
            {plant.nickname}
          </Text>
          <Pressable
            onPress={handleToggleEdit}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Düzenle"
            style={styles.headerBtn}
          >
            <Ionicons
              name={isEditing ? 'checkmark-done' : 'create-outline'}
              size={22}
              color={colors.leaf}
            />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={[styles.heroCard, { backgroundColor: colors.card }]}>
            <View style={styles.heroRow}>
              <PlantPot
                isThirsty={isDue || sensor.isThirsty}
                waterTrigger={waterTriggers[plant.id] ?? 0}
                size={80}
              />
              <View style={styles.flex}>
                <Text style={[styles.speciesLabel, { color: colors.muted }]}>
                  {speciesName}
                </Text>
                <Text style={[styles.statusText, { color: colors.ink }]}>
                  {formatCheckStatusText(plant)}
                </Text>
                <Text style={[styles.intervalMeta, { color: colors.muted }]}>
                  {winter
                    ? `Kış aralığı: ${effectiveInterval} gün (temel ${plant.intervalDays} gün × 1,5)`
                    : `Kontrol sıklığı: ${plant.intervalDays} günde bir`}
                </Text>
              </View>
              <WaterRing
                daysLeft={daysLeft}
                intervalDays={effectiveInterval}
                size={60}
              />
            </View>

            <View style={styles.actionRow}>
              <AppButton
                label="Suladım"
                onPress={() => void handleWater()}
                loading={isSaving}
                style={styles.flex}
              />
              <AppButton
                label="Toprak hâlâ nemli"
                variant="ghost"
                onPress={() => void handleStillMoist()}
                disabled={isSaving}
                style={styles.flex}
              />
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <View style={styles.suggestionHeader}>
              <Ionicons name="leaf-outline" size={20} color={colors.leaf} />
              <Text style={[styles.sensorCardTitle, { color: colors.ink }]}>
                Yaprak Analizi{aiMode === 'mock' ? ' (Demo)' : ''}
              </Text>
            </View>
            <Text style={[styles.sensorMeta, { color: colors.muted }]}>
              Yaprak fotoğrafını inceleyip bakım önerisi al. Kesin teşhis
              değildir.
            </Text>
            <AppButton
              label="Yaprak fotoğrafı analiz et"
              variant="ghost"
              onPress={() => setIsLeafModalOpen(true)}
            />
          </View>

          {sensor.kind === 'thirsty' ? (
            <View
              style={[
                styles.suggestionCard,
                { backgroundColor: colors.warningBg },
              ]}
            >
              <View style={styles.suggestionHeader}>
                <Ionicons
                  name="water-outline"
                  size={20}
                  color={colors.warningInk}
                />
                <Text
                  style={[styles.suggestionTitle, { color: colors.warningInk }]}
                >
                  Susamış olabilir (Nem %{sensor.moisture})
                </Text>
              </View>
              <Text style={[styles.suggestionBody, { color: colors.ink }]}>
                Toprak nemi belirlenen %{sensor.threshold} eşiğinin altında.
                {sensor.temp !== null ? ` Sıcaklık: ${sensor.temp}°C.` : ''}
                {sensor.humidity !== null ? ` Ortam nemi: %${sensor.humidity}.` : ''}
                {sensor.updatedAt !== null
                  ? ` Son ölçüm: ${formatShortDate(sensor.updatedAt)}.`
                  : ''}
              </Text>
            </View>
          ) : sensor.kind === 'ok' ? (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <View style={styles.suggestionHeader}>
                <Ionicons name="water" size={20} color={colors.water} />
                <Text style={[styles.sensorCardTitle, { color: colors.ink }]}>
                  Sensör: Nem %{sensor.moisture}
                </Text>
              </View>
              <Text style={[styles.sensorMeta, { color: colors.muted }]}>
                Eşik: %{sensor.threshold}
                {sensor.temp !== null ? ` • Sıcaklık: ${sensor.temp}°C` : ''}
                {sensor.humidity !== null ? ` • Ortam: %${sensor.humidity}` : ''}
                {sensor.updatedAt !== null
                  ? ` • ${formatShortDate(sensor.updatedAt)}`
                  : ''}
              </Text>
            </View>
          ) : sensor.kind === 'stale' ? (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <View style={styles.suggestionHeader}>
                <Ionicons name="time-outline" size={20} color={colors.muted} />
                <Text style={[styles.sensorCardTitle, { color: colors.ink }]}>
                  Sensör verisi güncel değil
                </Text>
              </View>
              <Text style={[styles.sensorMeta, { color: colors.muted }]}>
                Son ölçüm 10 dakikadan eski olduğu için takvime dönüldü.
              </Text>
            </View>
          ) : sensor.kind === 'disconnected' ? (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <View style={styles.suggestionHeader}>
                <Ionicons
                  name="alert-circle-outline"
                  size={20}
                  color={colors.muted}
                />
                <Text style={[styles.sensorCardTitle, { color: colors.ink }]}>
                  Sensör okunamıyor
                </Text>
              </View>
              <Text style={[styles.sensorMeta, { color: colors.muted }]}>
                Nem probu bağlı değil veya geçersiz değer döndürdü; takvime dönüldü.
              </Text>
            </View>
          ) : null}

          {showExtendSuggestion ? (
            <View
              style={[
                styles.suggestionCard,
                { backgroundColor: colors.warningBg },
              ]}
            >
              <View style={styles.suggestionHeader}>
                <Ionicons
                  name="bulb-outline"
                  size={20}
                  color={colors.warningInk}
                />
                <Text
                  style={[styles.suggestionTitle, { color: colors.warningInk }]}
                >
                  Aralığı 1 gün uzatmak ister misin?
                </Text>
              </View>
              <Text style={[styles.suggestionBody, { color: colors.ink }]}>
                Toprak üst üste {consecutiveStillMoist} kez hâlâ nemli çıktı.
                Aralığı {plant.intervalDays} günden {plant.intervalDays + 1} güne
                çıkarmak daha uygun olabilir.
              </Text>
              <AppButton
                label={`Aralığı ${plant.intervalDays + 1} güne çıkar`}
                onPress={() => void handleExtendInterval()}
                disabled={isSaving}
                style={styles.suggestionBtn}
              />
            </View>
          ) : null}

          {isEditing ? (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
              <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                Bitkiyi düzenle
              </Text>
              <AppInput
                label="Takma ad"
                value={editNickname}
                onChangeText={setEditNickname}
                maxLength={60}
              />
              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Temel sulama aralığı (gün)
              </Text>
              <View style={styles.stepperRow}>
                <Pressable
                  onPress={() => setEditInterval((d) => Math.max(1, d - 1))}
                  style={[styles.stepBtn, { borderColor: colors.border }]}
                >
                  <Ionicons name="remove" size={20} color={colors.ink} />
                </Pressable>
                <Text style={[styles.stepValue, { color: colors.ink }]}>
                  {editInterval} gün
                </Text>
                <Pressable
                  onPress={() => setEditInterval((d) => Math.min(60, d + 1))}
                  style={[styles.stepBtn, { borderColor: colors.border }]}
                >
                  <Ionicons name="add" size={20} color={colors.ink} />
                </Pressable>
              </View>
              <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                Sensör nem uyarı eşiği (%)
              </Text>
              <View style={styles.stepperRow}>
                <Pressable
                  onPress={() => setEditThreshold((t) => Math.max(5, t - 5))}
                  style={[styles.stepBtn, { borderColor: colors.border }]}
                >
                  <Ionicons name="remove" size={20} color={colors.ink} />
                </Pressable>
                <Text style={[styles.stepValue, { color: colors.ink }]}>
                  %{editThreshold}
                </Text>
                <Pressable
                  onPress={() => setEditThreshold((t) => Math.min(80, t + 5))}
                  style={[styles.stepBtn, { borderColor: colors.border }]}
                >
                  <Ionicons name="add" size={20} color={colors.ink} />
                </Pressable>
              </View>
              <Text style={[styles.plantIdHint, { color: colors.muted }]}>
                Bitki ID (gateway için): {plant.id}
              </Text>
              <View style={styles.editActions}>
                <AppButton
                  label="Kaydet"
                  onPress={() => void handleSaveEdit()}
                  loading={isSaving}
                  style={styles.flex}
                />
                <AppButton
                  label="Bitkiyi sil"
                  variant="danger"
                  onPress={handleDelete}
                  disabled={isSaving}
                  style={styles.flex}
                />
              </View>
            </View>
          ) : null}

          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Bakım rehberi
            </Text>

            {species ? (
              <>
                <GuideRow
                  icon="hand-left-outline"
                  label="Nasıl kontrol edilir"
                  value={species.kontrol}
                />
                <GuideRow
                  icon="calendar-outline"
                  label="Ne sıklıkla"
                  value={
                    winter
                      ? `${species.aralikGun} günde bir (Kasım–Mart: ~${getEffectiveIntervalDays(species.aralikGun)} gün)`
                      : `${species.aralikGun} günde bir`
                  }
                />
                <GuideRow
                  icon="sunny-outline"
                  label="Işık"
                  value={species.isik}
                />
                <GuideRow
                  icon="water-outline"
                  label="Az su belirtisi"
                  value={species.azSuBelirtisi}
                />
                <GuideRow
                  icon="rainy-outline"
                  label="Fazla su belirtisi"
                  value={species.fazlaSuBelirtisi}
                />
                {species.evcilUyari ? (
                  <View
                    style={[styles.petAlert, { backgroundColor: colors.dangerBg }]}
                  >
                    <Ionicons
                      name="paw-outline"
                      size={18}
                      color={colors.danger}
                    />
                    <Text style={[styles.petText, { color: colors.danger }]}>
                      Evcil hayvan uyarısı: {species.evcilUyari}
                    </Text>
                  </View>
                ) : null}
              </>
            ) : (
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                Bu bitki rehberde yer almıyor. Parmağını toprağın 2–3 cm altına
                batırarak nem durumunu kontrol edebilirsin; üstü kuruysa sula,
                nemliyse ertele.
              </Text>
            )}
          </View>

          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Sulama geçmişi
            </Text>
            {logs.length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                Henüz sulama veya toprak kontrolü kaydı yok.
              </Text>
            ) : (
              logs.slice(0, 15).map((entry) => (
                <View
                  key={entry.id}
                  style={[styles.logRow, { borderBottomColor: colors.border }]}
                >
                  <Ionicons
                    name={
                      entry.type === 'watered'
                        ? 'water'
                        : 'time-outline'
                    }
                    size={18}
                    color={
                      entry.type === 'watered' ? colors.water : colors.sun
                    }
                  />
                  <Text style={[styles.logType, { color: colors.ink }]}>
                    {entry.type === 'watered' ? 'Suladım' : 'Toprak hâlâ nemli (+2 gün)'}
                  </Text>
                  <Text style={[styles.logDate, { color: colors.muted }]}>
                    {formatShortDate(entry.at)}
                  </Text>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      </SafeAreaView>

      <LeafAnalysisModal
        visible={isLeafModalOpen}
        uid={uid}
        plantId={plant.id}
        speciesId={plant.speciesId}
        speciesName={speciesName}
        nickname={plant.nickname}
        onClose={() => setIsLeafModalOpen(false)}
      />
    </Modal>
  );
}

function GuideRow({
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
    <View style={styles.guideRow}>
      <Ionicons name={icon} size={18} color={colors.leaf} style={styles.guideIcon} />
      <View style={styles.flex}>
        <Text style={[styles.guideLabel, { color: colors.muted }]}>{label}</Text>
        <Text style={[styles.guideValue, { color: colors.ink }]}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1, flexShrink: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.heading,
    fontSize: 18,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 36,
  },
  heroCard: {
    borderRadius: 24,
    padding: 18,
    marginBottom: 14,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  speciesLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    marginBottom: 2,
  },
  statusText: {
    fontFamily: fonts.heading,
    fontSize: 17,
    lineHeight: 22,
    marginBottom: 4,
  },
  intervalMeta: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
  },
  suggestionCard: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  suggestionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  suggestionTitle: {
    fontFamily: fonts.heading,
    fontSize: 16,
  },
  suggestionBody: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  suggestionBtn: {
    alignSelf: 'flex-start',
  },
  card: {
    borderRadius: 24,
    padding: 18,
    marginBottom: 14,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 17,
    marginBottom: 12,
  },
  fieldLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    marginBottom: 8,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    fontFamily: fonts.headingBold,
    fontSize: 18,
  },
  editActions: {
    flexDirection: 'row',
    gap: 8,
  },
  guideRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  guideIcon: {
    marginTop: 2,
  },
  guideLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    marginBottom: 2,
  },
  guideValue: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
  petAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    padding: 12,
    marginTop: 4,
  },
  petText: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    lineHeight: 18,
  },
  emptyText: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  logType: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
  },
  logDate: {
    fontFamily: fonts.body,
    fontSize: 12,
  },
  sensorCardTitle: {
    fontFamily: fonts.heading,
    fontSize: 16,
  },
  sensorMeta: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  plantIdHint: {
    fontFamily: fonts.body,
    fontSize: 12,
    marginBottom: 12,
  },
});
