import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getSpeciesById, SPECIES_LIST } from '../data/speciesGuide';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { CUSTOM_SPECIES_ID } from '../types/plant';
import {
  DAY_MS,
  getEffectiveIntervalDays,
  isWinterSeason,
} from '../utils/plantSchedule';
import { AppButton } from './AppButton';
import { AppInput } from './AppInput';

type WateredChoice = 'today' | 'daysAgo' | 'unknown';

const DAYS_AGO_OPTIONS = [1, 2, 3, 5, 7];

interface AddPlantModalProps {
  visible: boolean;
  initialSpeciesId?: string | null;
  isSaving?: boolean;
  onClose: () => void;
  onSubmit: (data: {
    speciesId: string;
    nickname: string;
    intervalDays: number;
    lastWateredAt: number | null;
  }) => Promise<boolean>;
}

export function AddPlantModal({
  visible,
  initialSpeciesId = null,
  isSaving = false,
  onClose,
  onSubmit,
}: AddPlantModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      {visible ? (
        <AddPlantModalContent
          key={initialSpeciesId ?? 'new'}
          initialSpeciesId={initialSpeciesId}
          isSaving={isSaving}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </Modal>
  );
}

function AddPlantModalContent({
  initialSpeciesId = null,
  isSaving = false,
  onClose,
  onSubmit,
}: Omit<AddPlantModalProps, 'visible'>) {
  const colors = useThemeColors();
  const initialSpecies = initialSpeciesId ? getSpeciesById(initialSpeciesId) : null;

  const [step, setStep] = useState<'select' | 'details'>(
    initialSpecies ? 'details' : 'select'
  );
  const [search, setSearch] = useState('');
  const [speciesId, setSpeciesId] = useState<string>(
    initialSpecies ? initialSpecies.id : CUSTOM_SPECIES_ID
  );
  const [nickname, setNickname] = useState(
    initialSpecies ? initialSpecies.ad : ''
  );
  const [intervalDays, setIntervalDays] = useState(
    initialSpecies ? initialSpecies.aralikGun : 7
  );
  const [wateredChoice, setWateredChoice] = useState<WateredChoice>('today');
  const [daysAgo, setDaysAgo] = useState(2);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredSpecies = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return SPECIES_LIST;
    return SPECIES_LIST.filter(
      (s) =>
        s.ad.toLowerCase().includes(q) ||
        s.isik.toLowerCase().includes(q) ||
        s.kontrol.toLowerCase().includes(q)
    );
  }, [search]);

  const selectedSpecies = getSpeciesById(speciesId);
  const winter = isWinterSeason();
  const effectiveWinterDays = getEffectiveIntervalDays(intervalDays);

  const handleSelectSpecies = (id: string) => {
    const found = getSpeciesById(id);
    if (found) {
      setSpeciesId(found.id);
      setNickname(found.ad);
      setIntervalDays(found.aralikGun);
    } else {
      setSpeciesId(CUSTOM_SPECIES_ID);
      setNickname('');
      setIntervalDays(7);
    }
    setFormError(null);
    setStep('details');
  };

  const handleSave = async () => {
    const trimmed = nickname.trim();
    if (!trimmed) {
      setFormError('Bitkine kısa bir isim ver.');
      return;
    }
    if (trimmed.length > 60) {
      setFormError('İsim en fazla 60 karakter olabilir.');
      return;
    }

    const now = Date.now();
    let lastWateredAt: number | null = now;
    if (wateredChoice === 'daysAgo') {
      lastWateredAt = now - daysAgo * DAY_MS;
    } else if (wateredChoice === 'unknown') {
      lastWateredAt = null;
    }

    setFormError(null);
    const ok = await onSubmit({
      speciesId,
      nickname: trimmed,
      intervalDays,
      lastWateredAt,
    });
    if (ok) {
      onClose();
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Pressable
              onPress={
                step === 'details' && !initialSpeciesId
                  ? () => setStep('select')
                  : onClose
              }
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={
                step === 'details' && !initialSpeciesId ? 'Geri dön' : 'Kapat'
              }
              style={styles.headerBtn}
            >
              <Ionicons
                name={step === 'details' && !initialSpeciesId ? 'arrow-back' : 'close'}
                size={24}
                color={colors.ink}
              />
            </Pressable>
            <Text style={[styles.headerTitle, { color: colors.ink }]}>
              {step === 'select' ? 'Bitki seç' : 'Bitki ekle'}
            </Text>
            <View style={styles.headerBtn} />
          </View>

          {step === 'select' ? (
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons name="search" size={18} color={colors.muted} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Rehberde bitki ara..."
                  placeholderTextColor={colors.muted}
                  style={[styles.searchInput, { color: colors.ink }]}
                  accessibilityLabel="Rehberde bitki ara"
                />
              </View>

              <Pressable
                onPress={() => handleSelectSpecies(CUSTOM_SPECIES_ID)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.customCard,
                  {
                    backgroundColor: colors.waterSurface,
                    borderColor: colors.water,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.flex}>
                  <Text style={[styles.customTitle, { color: colors.ink }]}>
                    Rehberde olmayan bitki
                  </Text>
                  <Text style={[styles.customSub, { color: colors.muted }]}>
                    Sulama aralığını kendin belirle
                  </Text>
                </View>
                <Ionicons name="add-circle" size={26} color={colors.water} />
              </Pressable>

              {filteredSpecies.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => handleSelectSpecies(item.id)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.speciesRow,
                    {
                      backgroundColor: colors.card,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[styles.speciesName, { color: colors.ink }]}>
                      {item.ad}
                    </Text>
                    <Text style={[styles.speciesMeta, { color: colors.muted }]}>
                      {item.aralikGun} günde bir kontrol · {item.isik}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={colors.muted} />
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={[styles.selectedBanner, { backgroundColor: colors.card }]}>
                <View style={styles.flex}>
                  <Text style={[styles.selectedLabel, { color: colors.muted }]}>
                    Seçilen tür
                  </Text>
                  <Text style={[styles.selectedName, { color: colors.ink }]}>
                    {selectedSpecies ? selectedSpecies.ad : 'Özel bitki (rehber dışı)'}
                  </Text>
                </View>
                {!initialSpeciesId ? (
                  <Pressable
                    onPress={() => setStep('select')}
                    hitSlop={8}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.changeLink, { color: colors.leaf }]}>
                      Değiştir
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <AppInput
                label="Takma ad"
                value={nickname}
                onChangeText={setNickname}
                placeholder="Örn: Salon Monstera'm"
                maxLength={60}
                error={formError}
              />

              <View style={[styles.sectionCard, { backgroundColor: colors.card }]}>
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                  Kontrol sıklığı (gün)
                </Text>
                <View style={styles.stepperRow}>
                  <Pressable
                    onPress={() => setIntervalDays((d) => Math.max(1, d - 1))}
                    accessibilityRole="button"
                    accessibilityLabel="Aralığı 1 gün azalt"
                    style={[styles.stepBtn, { borderColor: colors.border }]}
                  >
                    <Ionicons name="remove" size={20} color={colors.ink} />
                  </Pressable>
                  <Text style={[styles.stepValue, { color: colors.ink }]}>
                    {intervalDays} gün
                  </Text>
                  <Pressable
                    onPress={() => setIntervalDays((d) => Math.min(60, d + 1))}
                    accessibilityRole="button"
                    accessibilityLabel="Aralığı 1 gün artır"
                    style={[styles.stepBtn, { borderColor: colors.border }]}
                  >
                    <Ionicons name="add" size={20} color={colors.ink} />
                  </Pressable>
                </View>
                {winter ? (
                  <Text style={[styles.winterNote, { color: colors.muted }]}>
                    Kasım–Mart döneminde aralık yaklaşık 1,5× ({effectiveWinterDays}{' '}
                    gün) olarak hesaplanır; istediğin zaman değiştirebilirsin.
                  </Text>
                ) : (
                  <Text style={[styles.winterNote, { color: colors.muted }]}>
                    {selectedSpecies
                      ? `Rehber önerisi: ${selectedSpecies.aralikGun} gün (${selectedSpecies.kontrol})`
                      : 'Toprağı kontrol etme sıklığını 1–60 gün arasında seçebilirsin.'}
                  </Text>
                )}
              </View>

              <View style={[styles.sectionCard, { backgroundColor: colors.card }]}>
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                  En son ne zaman suladın?
                </Text>
                {(
                  [
                    { key: 'today', label: 'Bugün', sub: 'Sonraki kontrol aralığa göre kurulur' },
                    { key: 'daysAgo', label: 'Birkaç gün önce', sub: 'Kaç gün önce olduğunu seç' },
                    { key: 'unknown', label: 'Bilmiyorum', sub: 'Hemen toprak kontrolü önerilir' },
                  ] as const
                ).map((opt) => {
                  const selected = wateredChoice === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setWateredChoice(opt.key)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      style={[
                        styles.choiceRow,
                        {
                          borderColor: selected ? colors.leaf : colors.border,
                          backgroundColor: selected ? colors.waterSurface : 'transparent',
                        },
                      ]}
                    >
                      <View style={styles.flex}>
                        <Text style={[styles.choiceTitle, { color: colors.ink }]}>
                          {opt.label}
                        </Text>
                        <Text style={[styles.choiceSub, { color: colors.muted }]}>
                          {opt.sub}
                        </Text>
                      </View>
                      <Ionicons
                        name={selected ? 'radio-button-on' : 'radio-button-off'}
                        size={22}
                        color={selected ? colors.leaf : colors.muted}
                      />
                    </Pressable>
                  );
                })}

                {wateredChoice === 'daysAgo' ? (
                  <View style={styles.daysAgoWrap}>
                    <Text style={[styles.daysAgoLabel, { color: colors.muted }]}>
                      Kaç gün önce sulandı?
                    </Text>
                    <View style={styles.chipsRow}>
                      {DAYS_AGO_OPTIONS.map((d) => {
                        const active = daysAgo === d;
                        return (
                          <Pressable
                            key={d}
                            onPress={() => setDaysAgo(d)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            style={[
                              styles.dayChip,
                              {
                                backgroundColor: active ? colors.leaf : 'transparent',
                                borderColor: active ? colors.leaf : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.dayChipText,
                                { color: active ? colors.onLeaf : colors.ink },
                              ]}
                            >
                              {d} gün
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : null}
              </View>

              <AppButton
                label="Bitkiyi ekle"
                onPress={() => void handleSave()}
                loading={isSaving}
                style={styles.saveBtn}
              />
            </ScrollView>
          )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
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
    fontFamily: fonts.heading,
    fontSize: 18,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 36,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    minHeight: 46,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    paddingVertical: 8,
  },
  customCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  customTitle: {
    fontFamily: fonts.heading,
    fontSize: 16,
    marginBottom: 2,
  },
  customSub: {
    fontFamily: fonts.body,
    fontSize: 13,
  },
  speciesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    padding: 15,
    marginBottom: 10,
  },
  speciesName: {
    fontFamily: fonts.heading,
    fontSize: 16,
    marginBottom: 2,
  },
  speciesMeta: {
    fontFamily: fonts.body,
    fontSize: 13,
  },
  selectedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  selectedLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    marginBottom: 2,
  },
  selectedName: {
    fontFamily: fonts.heading,
    fontSize: 17,
  },
  changeLink: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
  },
  sectionCard: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 16,
    marginBottom: 12,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  stepBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    fontFamily: fonts.headingBold,
    fontSize: 20,
  },
  winterNote: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    marginBottom: 8,
  },
  choiceTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    marginBottom: 2,
  },
  choiceSub: {
    fontFamily: fonts.body,
    fontSize: 12,
  },
  daysAgoWrap: {
    marginTop: 6,
  },
  daysAgoLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    marginBottom: 8,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dayChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
    minHeight: 36,
    justifyContent: 'center',
  },
  dayChipText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  saveBtn: {
    marginTop: 4,
  },
});
