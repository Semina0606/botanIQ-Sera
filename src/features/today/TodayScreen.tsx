import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import dailyFacts from '../../../veri/gunluk-bilgiler.json';
import type { MainTabParamList } from '../../app/RootNavigator';
import { AddPlantModal } from '../../components/AddPlantModal';
import { AppButton } from '../../components/AppButton';
import { FactCard } from '../../components/FactCard';
import { NotificationPermissionCard } from '../../components/NotificationPermissionCard';
import { PlantCard } from '../../components/PlantCard';
import { PlantDetailModal } from '../../components/PlantDetailModal';
import { PlantPot } from '../../components/PlantPot';
import {
  EmptyState,
  ErrorState,
  OfflineBanner,
  SkeletonList,
} from '../../components/ScreenState';
import { TodayPlantScannerSection } from '../../components/TodayPlantScannerSection';
import { useAuthStore } from '../../stores/useAuthStore';
import { useNetworkStore } from '../../stores/useNetworkStore';
import { useNotificationStore } from '../../stores/useNotificationStore';
import { usePlantStore } from '../../stores/usePlantStore';
import { useThemeColors } from '../../theme/colors';
import { fonts } from '../../theme/typography';
import {
  getConsecutiveStillMoistCount,
  getDaysUntilCheck,
  isPlantDue,
} from '../../utils/plantSchedule';
import { getSensorStatus } from '../../utils/sensorStatus';

function getInitialFactIndex(): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86_400_000);
  return dayOfYear % dailyFacts.length;
}

export function TodayScreen() {
  const colors = useThemeColors();
  const isOffline = useNetworkStore((s) => s.isOffline);
  const user = useAuthStore((s) => s.user);
  const plants = usePlantStore((s) => s.plants);
  const logsByPlant = usePlantStore((s) => s.logsByPlant);
  const sensorsByPlant = usePlantStore((s) => s.sensorsByPlant);
  const isLoading = usePlantStore((s) => s.isLoading);
  const isSaving = usePlantStore((s) => s.isSaving);
  const errorMessage = usePlantStore((s) => s.errorMessage);
  const waterTriggers = usePlantStore((s) => s.waterTriggers);
  const waterPlant = usePlantStore((s) => s.waterPlant);
  const snoozeStillMoist = usePlantStore((s) => s.snoozeStillMoist);
  const editPlant = usePlantStore((s) => s.editPlant);
  const addPlant = usePlantStore((s) => s.addPlant);

  const notifHydrated = useNotificationStore((s) => s.isHydrated);
  const permissionStatus = useNotificationStore((s) => s.permissionStatus);
  const promptDismissed = useNotificationStore((s) => s.promptDismissed);
  const requestPermission = useNotificationStore((s) => s.requestPermission);
  const dismissPrompt = useNotificationStore((s) => s.dismissPrompt);

  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const [factIndex, setFactIndex] = useState(getInitialFactIndex);
  const [selectedPlantId, setSelectedPlantId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalSpeciesId, setAddModalSpeciesId] = useState<string | null>(
    null
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const fact = dailyFacts[factIndex] ?? dailyFacts[0];
  const uid = user?.uid ?? '';

  const duePlants = useMemo(
    () =>
      plants
        .filter((p) => isPlantDue(p))
        .sort((a, b) => getDaysUntilCheck(a) - getDaysUntilCheck(b)),
    [plants]
  );

  const nextUpcoming = useMemo(() => {
    if (plants.length === 0 || duePlants.length > 0) return null;
    const sorted = [...plants].sort(
      (a, b) => getDaysUntilCheck(a) - getDaysUntilCheck(b)
    );
    return sorted[0] ?? null;
  }, [plants, duePlants.length]);

  const plantsNeedingExtension = useMemo(
    () =>
      plants.filter((p) => {
        if (p.intervalDays >= 60) return false;
        const logs = logsByPlant[p.id] ?? [];
        return getConsecutiveStillMoistCount(logs) >= 2;
      }),
    [plants, logsByPlant]
  );

  const sensorThirstyAlerts = useMemo(
    () =>
      plants
        .map((plant) => ({
          plant,
          sensor: getSensorStatus(
            sensorsByPlant[plant.id],
            plant.moistureThreshold,
            nowMs
          ),
        }))
        .filter((item) => item.sensor.isThirsty),
    [plants, sensorsByPlant, nowMs]
  );

  const staleSensorPlants = useMemo(
    () =>
      plants.filter(
        (plant) =>
          getSensorStatus(
            sensorsByPlant[plant.id],
            plant.moistureThreshold,
            nowMs
          ).isStale
      ),
    [plants, sensorsByPlant, nowMs]
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.heading, { color: colors.ink }]}>Bugün</Text>
        <OfflineBanner isOffline={isOffline} />

        {notifHydrated && permissionStatus === 'undetermined' && !promptDismissed ? (
          <NotificationPermissionCard
            onAllow={() => {
              void requestPermission();
            }}
            onDismiss={dismissPrompt}
          />
        ) : null}

        {errorMessage ? <ErrorState message={errorMessage} /> : null}

        {sensorThirstyAlerts.map(({ plant, sensor }) => (
          <View
            key={`sensor-thirsty-${plant.id}`}
            style={[styles.tipCard, { backgroundColor: colors.warningBg }]}
          >
            <Text style={[styles.tipTitle, { color: colors.warningInk }]}>
              {plant.nickname}: Susamış olabilir
            </Text>
            <Text style={[styles.tipBody, { color: colors.ink }]}>
              Sensör nemi %{sensor.moisture} (eşik %{sensor.threshold}). Toprağı
              parmağınla kontrol edip gerekirse sula.
            </Text>
            <View style={styles.sensorActionsRow}>
              <AppButton
                label="Suladım"
                onPress={() => {
                  if (uid) void waterPlant(uid, plant.id);
                }}
                disabled={isSaving}
                style={styles.sensorActionBtn}
              />
              <AppButton
                label="Hâlâ nemli"
                variant="ghost"
                onPress={() => {
                  if (uid) void snoozeStillMoist(uid, plant.id);
                }}
                disabled={isSaving}
                style={styles.sensorActionBtn}
              />
            </View>
          </View>
        ))}

        {staleSensorPlants.map((plant) => (
          <View
            key={`sensor-stale-${plant.id}`}
            style={[styles.staleCard, { backgroundColor: colors.card }]}
          >
            <Text style={[styles.staleTitle, { color: colors.ink }]}>
              {plant.nickname}: Sensör verisi güncel değil
            </Text>
            <Text style={[styles.staleBody, { color: colors.muted }]}>
              Son ölçüm 10 dakikadan eski olduğu için sulama takvimine dönüldü.
            </Text>
          </View>
        ))}

        {isLoading && plants.length === 0 ? (
          <SkeletonList count={2} />
        ) : plants.length === 0 ? (
          <EmptyState
            illustration={<PlantPot size={84} />}
            title="İlk bitkini ekle"
            description="Bitkilerini eklediğinde sulama zamanı gelenler burada görünecek. Hatırlatmalar geldiğinde önce toprağı kontrol etmen yeterli."
            actionLabel="Bitkilerime git"
            onAction={() => navigation.navigate('Plants')}
          />
        ) : duePlants.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Kontrol zamanı ({duePlants.length})
            </Text>
            {duePlants.map((plant) => (
              <PlantCard
                key={plant.id}
                plant={plant}
                sensorReading={sensorsByPlant[plant.id]}
                nowMs={nowMs}
                waterTrigger={waterTriggers[plant.id] ?? 0}
                onPress={() => setSelectedPlantId(plant.id)}
                showQuickActions
                isBusy={isSaving}
                onWater={() => {
                  if (uid) void waterPlant(uid, plant.id);
                }}
                onStillMoist={() => {
                  if (uid) void snoozeStillMoist(uid, plant.id);
                }}
              />
            ))}
          </View>
        ) : (
          <View style={[styles.allGoodCard, { backgroundColor: colors.card }]}>
            <PlantPot isThirsty={false} size={76} />
            <Text style={[styles.allGoodTitle, { color: colors.ink }]}>
              Bugün tüm bitkilerin keyifli
            </Text>
            {nextUpcoming ? (
              <Text style={[styles.allGoodSub, { color: colors.muted }]}>
                Sıradaki kontrol {getDaysUntilCheck(nextUpcoming)} gün sonra (
                {nextUpcoming.nickname}).
              </Text>
            ) : null}
          </View>
        )}

        {plantsNeedingExtension.map((plant) => (
          <View
            key={`ext-${plant.id}`}
            style={[styles.tipCard, { backgroundColor: colors.warningBg }]}
          >
            <Text style={[styles.tipTitle, { color: colors.warningInk }]}>
              {plant.nickname}: toprak üst üste nemli çıktı
            </Text>
            <Text style={[styles.tipBody, { color: colors.ink }]}>
              Sulama aralığını {plant.intervalDays} günden {plant.intervalDays + 1}{' '}
              güne uzatmak ister misin?
            </Text>
            <AppButton
              label={`Aralığı ${plant.intervalDays + 1} güne çıkar`}
              onPress={() => {
                if (uid) {
                  void editPlant(uid, plant.id, {
                    intervalDays: plant.intervalDays + 1,
                  });
                }
              }}
              disabled={isSaving}
              style={styles.tipBtn}
            />
          </View>
        ))}

        {fact ? (
          <FactCard
            title={fact.baslik}
            body={fact.metin}
            onNext={() => setFactIndex((prev) => (prev + 1) % dailyFacts.length)}
          />
        ) : null}

        <TodayPlantScannerSection
          uid={uid}
          plants={plants}
          duePlants={duePlants}
          thirstyPlantIds={sensorThirstyAlerts.map((item) => item.plant.id)}
          onAddPlantFromScan={(matchedSpeciesId) => {
            setAddModalSpeciesId(matchedSpeciesId);
            setIsAddModalOpen(true);
          }}
        />
      </ScrollView>

      <AddPlantModal
        visible={isAddModalOpen}
        initialSpeciesId={addModalSpeciesId}
        isSaving={isSaving}
        onClose={() => {
          setIsAddModalOpen(false);
          setAddModalSpeciesId(null);
        }}
        onSubmit={async (input) => {
          if (!uid) return false;
          return addPlant(uid, input);
        }}
      />

      <PlantDetailModal
        plantId={selectedPlantId}
        onClose={() => setSelectedPlantId(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 20, paddingBottom: 32 },
  heading: {
    fontFamily: fonts.heading,
    fontSize: 28,
    marginBottom: 14,
  },
  section: {
    marginBottom: 6,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
    marginBottom: 10,
  },
  allGoodCard: {
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    marginBottom: 14,
  },
  allGoodTitle: {
    fontFamily: fonts.heading,
    fontSize: 19,
    marginTop: 10,
    marginBottom: 4,
    textAlign: 'center',
  },
  allGoodSub: {
    fontFamily: fonts.body,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  tipCard: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  tipTitle: {
    fontFamily: fonts.heading,
    fontSize: 15,
    marginBottom: 4,
  },
  tipBody: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 10,
  },
  tipBtn: {
    alignSelf: 'flex-start',
  },
  sensorActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sensorActionBtn: {
    flex: 1,
  },
  staleCard: {
    borderRadius: 20,
    padding: 14,
    marginBottom: 12,
  },
  staleTitle: {
    fontFamily: fonts.heading,
    fontSize: 15,
    marginBottom: 2,
  },
  staleBody: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
  },
});
