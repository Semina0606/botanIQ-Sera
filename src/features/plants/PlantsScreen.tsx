import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddPlantModal } from '../../components/AddPlantModal';
import { PlantCard } from '../../components/PlantCard';
import { PlantDetailModal } from '../../components/PlantDetailModal';
import { PlantPot } from '../../components/PlantPot';
import {
  EmptyState,
  ErrorState,
  OfflineBanner,
  SkeletonList,
} from '../../components/ScreenState';
import { useAuthStore } from '../../stores/useAuthStore';
import { useNetworkStore } from '../../stores/useNetworkStore';
import { useNotificationStore } from '../../stores/useNotificationStore';
import { usePlantStore } from '../../stores/usePlantStore';
import { useThemeColors } from '../../theme/colors';
import { fonts } from '../../theme/typography';
import { getDaysUntilCheck } from '../../utils/plantSchedule';

export function PlantsScreen() {
  const colors = useThemeColors();
  const isOffline = useNetworkStore((s) => s.isOffline);
  const user = useAuthStore((s) => s.user);
  const plants = usePlantStore((s) => s.plants);
  const sensorsByPlant = usePlantStore((s) => s.sensorsByPlant);
  const isLoading = usePlantStore((s) => s.isLoading);
  const isSaving = usePlantStore((s) => s.isSaving);
  const errorMessage = usePlantStore((s) => s.errorMessage);
  const waterTriggers = usePlantStore((s) => s.waterTriggers);
  const addPlant = usePlantStore((s) => s.addPlant);

  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedPlantId, setSelectedPlantId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);
  const pendingPlantId = useNotificationStore((s) => s.pendingPlantId);
  const setPendingPlantId = useNotificationStore((s) => s.setPendingPlantId);

  const activePlantId =
    selectedPlantId ??
    (pendingPlantId && plants.some((p) => p.id === pendingPlantId)
      ? pendingPlantId
      : null);

  const uid = user?.uid ?? '';

  const sortedPlants = useMemo(
    () =>
      [...plants].sort(
        (a, b) => getDaysUntilCheck(a) - getDaysUntilCheck(b)
      ),
    [plants]
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <Text style={[styles.heading, { color: colors.ink }]}>Bitkilerim</Text>
          <Pressable
            onPress={() => setShowAddModal(true)}
            accessibilityRole="button"
            accessibilityLabel="Yeni bitki ekle"
            style={({ pressed }) => [
              styles.addPill,
              {
                backgroundColor: colors.leaf,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons name="add" size={18} color={colors.onLeaf} />
            <Text style={[styles.addPillText, { color: colors.onLeaf }]}>
              Bitki ekle
            </Text>
          </Pressable>
        </View>

        <OfflineBanner isOffline={isOffline} />
        {errorMessage ? <ErrorState message={errorMessage} /> : null}

        {isLoading && plants.length === 0 ? (
          <SkeletonList count={3} />
        ) : sortedPlants.length === 0 ? (
          <EmptyState
            illustration={<PlantPot size={84} />}
            title="İlk bitkini ekle"
            description="Rehberden bir bitki seç ya da kendi bitkini ekle; sulama zamanını birlikte takip edelim."
            actionLabel="Bitki ekle"
            onAction={() => setShowAddModal(true)}
          />
        ) : (
          sortedPlants.map((plant) => (
            <PlantCard
              key={plant.id}
              plant={plant}
              sensorReading={sensorsByPlant[plant.id]}
              nowMs={nowMs}
              waterTrigger={waterTriggers[plant.id] ?? 0}
              onPress={() => setSelectedPlantId(plant.id)}
            />
          ))
        )}
      </ScrollView>

      <AddPlantModal
        visible={showAddModal}
        isSaving={isSaving}
        onClose={() => setShowAddModal(false)}
        onSubmit={async (input) => {
          if (!uid) return false;
          return addPlant(uid, input);
        }}
      />

      <PlantDetailModal
        plantId={activePlantId}
        onClose={() => {
          setSelectedPlantId(null);
          setPendingPlantId(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 20, paddingBottom: 32 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  heading: {
    fontFamily: fonts.heading,
    fontSize: 28,
  },
  addPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 9,
    minHeight: 40,
  },
  addPillText: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
});
