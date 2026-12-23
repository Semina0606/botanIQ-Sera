import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import dailyFacts from '../../../veri/gunluk-bilgiler.json';
import { AddPlantModal } from '../../components/AddPlantModal';
import { AppButton } from '../../components/AppButton';
import { FactCard } from '../../components/FactCard';
import { PlantIdentifyModal } from '../../components/PlantIdentifyModal';
import { OfflineBanner } from '../../components/ScreenState';
import { SPECIES_LIST } from '../../data/speciesGuide';
import { useAuthStore } from '../../stores/useAuthStore';
import { useNetworkStore } from '../../stores/useNetworkStore';
import { usePlantStore } from '../../stores/usePlantStore';
import { useThemeColors } from '../../theme/colors';
import { fonts } from '../../theme/typography';
import { getEffectiveIntervalDays, isWinterSeason } from '../../utils/plantSchedule';

export function DiscoverScreen() {
  const colors = useThemeColors();
  const isOffline = useNetworkStore((s) => s.isOffline);
  const user = useAuthStore((s) => s.user);
  const isSaving = usePlantStore((s) => s.isSaving);
  const addPlant = usePlantStore((s) => s.addPlant);

  const [factIndex, setFactIndex] = useState(0);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [addSpeciesId, setAddSpeciesId] = useState<string | null>(null);
  const [isIdentifyOpen, setIsIdentifyOpen] = useState(false);

  const fact = dailyFacts[factIndex] ?? dailyFacts[0];
  const uid = user?.uid ?? '';
  const winter = isWinterSeason();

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

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.heading, { color: colors.ink }]}>Keşfet</Text>
        <OfflineBanner isOffline={isOffline} />

        {fact ? (
          <FactCard
            title={fact.baslik}
            body={fact.metin}
            onNext={() => setFactIndex((prev) => (prev + 1) % dailyFacts.length)}
          />
        ) : null}

        <View style={[styles.identifyCard, { backgroundColor: colors.card }]}>
          <View style={styles.identifyRow}>
            <View
              style={[
                styles.identifyIcon,
                { backgroundColor: colors.waterSurface },
              ]}
            >
              <Ionicons name="camera-outline" size={20} color={colors.leaf} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.identifyTitle, { color: colors.ink }]}>
                Fotoğrafla Bitki Tanı
              </Text>
              <Text style={[styles.identifySub, { color: colors.muted }]}>
                Hangi bitkiye benzediğini, ideal ortam sıcaklığını ve bakım
                önerilerini öğren.
              </Text>
            </View>
          </View>
          <AppButton
            label="Fotoğraf çek veya seç"
            variant="ghost"
            onPress={() => setIsIdentifyOpen(true)}
          />
        </View>

        <Text style={[styles.sectionTitle, { color: colors.ink }]}>
          Bakım rehberi
        </Text>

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
            placeholder="Bitki veya ışık ara..."
            placeholderTextColor={colors.muted}
            style={[styles.searchInput, { color: colors.ink }]}
            accessibilityLabel="Bakım rehberinde ara"
          />
        </View>

        {filteredSpecies.map((item) => {
          const isExpanded = expandedId === item.id;
          return (
            <View
              key={item.id}
              style={[styles.speciesCard, { backgroundColor: colors.card }]}
            >
              <Pressable
                onPress={() =>
                  setExpandedId((prev) => (prev === item.id ? null : item.id))
                }
                accessibilityRole="button"
                accessibilityState={{ expanded: isExpanded }}
                style={styles.speciesHeader}
              >
                <View style={styles.flex}>
                  <Text style={[styles.speciesName, { color: colors.ink }]}>
                    {item.ad}
                  </Text>
                  <Text style={[styles.speciesMeta, { color: colors.muted }]}>
                    {winter
                      ? `${item.aralikGun} gün (kışın ~${getEffectiveIntervalDays(item.aralikGun)} gün)`
                      : `${item.aralikGun} günde bir`}{' '}
                    · {item.isik}
                  </Text>
                </View>
                <Ionicons
                  name={isExpanded ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color={colors.muted}
                />
              </Pressable>

              {isExpanded ? (
                <View style={[styles.detailsWrap, { borderTopColor: colors.border }]}>
                  <DetailLine label="Kontrol" value={item.kontrol} />
                  <DetailLine label="Az su belirtisi" value={item.azSuBelirtisi} />
                  <DetailLine
                    label="Fazla su belirtisi"
                    value={item.fazlaSuBelirtisi}
                  />
                  {item.evcilUyari ? (
                    <View
                      style={[styles.petBox, { backgroundColor: colors.dangerBg }]}
                    >
                      <Ionicons
                        name="paw-outline"
                        size={16}
                        color={colors.danger}
                      />
                      <Text style={[styles.petText, { color: colors.danger }]}>
                        {item.evcilUyari}
                      </Text>
                    </View>
                  ) : null}

                  <AppButton
                    label="Bitkilerime ekle"
                    onPress={() => setAddSpeciesId(item.id)}
                    style={styles.addBtn}
                  />
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>

      <AddPlantModal
        visible={Boolean(addSpeciesId)}
        initialSpeciesId={addSpeciesId}
        isSaving={isSaving}
        onClose={() => setAddSpeciesId(null)}
        onSubmit={async (input) => {
          if (!uid) return false;
          return addPlant(uid, input);
        }}
      />

      <PlantIdentifyModal
        visible={isIdentifyOpen}
        uid={uid}
        onClose={() => setIsIdentifyOpen(false)}
        onAddMatchedSpecies={(speciesId) => setAddSpeciesId(speciesId)}
      />
    </SafeAreaView>
  );
}

function DetailLine({ label, value }: { label: string; value: string }) {
  const colors = useThemeColors();
  return (
    <View style={styles.detailLine}>
      <Text style={[styles.detailLabel, { color: colors.muted }]}>{label}: </Text>
      <Text style={[styles.detailValue, { color: colors.ink }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1, flexShrink: 1 },
  content: { padding: 20, paddingBottom: 32 },
  heading: {
    fontFamily: fonts.heading,
    fontSize: 28,
    marginBottom: 14,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 20,
    marginTop: 6,
    marginBottom: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    minHeight: 46,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    paddingVertical: 8,
  },
  speciesCard: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 10,
  },
  speciesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  speciesName: {
    fontFamily: fonts.heading,
    fontSize: 17,
    marginBottom: 2,
  },
  speciesMeta: {
    fontFamily: fonts.body,
    fontSize: 13,
  },
  detailsWrap: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  detailLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  detailLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  detailValue: {
    fontFamily: fonts.body,
    fontSize: 13,
    flexShrink: 1,
  },
  petBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    padding: 10,
    marginTop: 4,
  },
  petText: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  addBtn: {
    marginTop: 8,
  },
  identifyCard: {
    borderRadius: 22,
    padding: 16,
    marginBottom: 14,
    gap: 12,
  },
  identifyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  identifyIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identifyTitle: {
    fontFamily: fonts.heading,
    fontSize: 17,
    marginBottom: 2,
  },
  identifySub: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
  },
});
