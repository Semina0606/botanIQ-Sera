import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getSpeciesById, getSpeciesDisplayName } from '../data/speciesGuide';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';
import type { Plant, SensorReading } from '../types/plant';
import {
  formatCheckStatusText,
  getDaysUntilCheck,
  getEffectiveIntervalDays,
} from '../utils/plantSchedule';
import { getSensorStatus } from '../utils/sensorStatus';
import { AppButton } from './AppButton';
import { PlantPot } from './PlantPot';
import { WaterRing } from './WaterRing';

interface PlantCardProps {
  plant: Plant;
  sensorReading?: SensorReading;
  nowMs?: number;
  waterTrigger?: number;
  onPress: () => void;
  showQuickActions?: boolean;
  onWater?: () => void;
  onStillMoist?: () => void;
  isBusy?: boolean;
}

export function PlantCard({
  plant,
  sensorReading,
  nowMs,
  waterTrigger = 0,
  onPress,
  showQuickActions = false,
  onWater,
  onStillMoist,
  isBusy = false,
}: PlantCardProps) {
  const colors = useThemeColors();
  const species = getSpeciesById(plant.speciesId);
  const speciesName = getSpeciesDisplayName(plant.speciesId);
  const daysLeft = getDaysUntilCheck(plant);
  const effectiveInterval = getEffectiveIntervalDays(plant.intervalDays);
  const isDue = daysLeft <= 0;
  const statusText = formatCheckStatusText(plant);
  const sensor = getSensorStatus(sensorReading, plant.moistureThreshold, nowMs);

  const showSpeciesSubtitle =
    plant.nickname.trim().toLowerCase() !== speciesName.toLowerCase();

  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${plant.nickname}, ${statusText}`}
        style={({ pressed }) => [styles.topRow, { opacity: pressed ? 0.85 : 1 }]}
      >
        <PlantPot
          isThirsty={isDue || sensor.isThirsty}
          waterTrigger={waterTrigger}
          size={64}
        />

        <View style={styles.info}>
          <Text style={[styles.nickname, { color: colors.ink }]} numberOfLines={1}>
            {plant.nickname}
          </Text>
          {showSpeciesSubtitle ? (
            <Text style={[styles.species, { color: colors.muted }]} numberOfLines={1}>
              {speciesName}
            </Text>
          ) : null}
          <Text
            style={[
              styles.status,
              { color: isDue ? colors.ink : colors.muted },
            ]}
            numberOfLines={2}
          >
            {statusText}
          </Text>
          {sensor.hasLiveMoisture ? (
            <View
              style={[
                styles.sensorPill,
                {
                  backgroundColor: sensor.isThirsty
                    ? colors.warningBg
                    : colors.waterSurface,
                },
              ]}
            >
              <Ionicons
                name="water"
                size={12}
                color={sensor.isThirsty ? colors.warningInk : colors.water}
              />
              <Text
                style={[
                  styles.sensorPillText,
                  {
                    color: sensor.isThirsty ? colors.warningInk : colors.ink,
                  },
                ]}
              >
                {sensor.isThirsty
                  ? `Nem %${sensor.moisture} • Susamış olabilir`
                  : `Nem: %${sensor.moisture}`}
              </Text>
            </View>
          ) : sensor.isStale ? (
            <Text style={[styles.sensorMuted, { color: colors.muted }]} numberOfLines={1}>
              Sensör verisi güncel değil • Takvime dönüldü
            </Text>
          ) : sensor.isDisconnected ? (
            <Text style={[styles.sensorMuted, { color: colors.muted }]} numberOfLines={1}>
              Sensör okunamıyor • Takvime dönüldü
            </Text>
          ) : null}
          {species ? (
            <Text style={[styles.checkHint, { color: colors.muted }]} numberOfLines={1}>
              {species.kontrol}
            </Text>
          ) : null}
        </View>

        <WaterRing
          daysLeft={daysLeft}
          intervalDays={effectiveInterval}
          size={56}
        />
      </Pressable>

      {showQuickActions && onWater && onStillMoist ? (
        <View style={styles.actionsRow}>
          <AppButton
            label="Suladım"
            onPress={onWater}
            disabled={isBusy}
            style={styles.actionPrimary}
          />
          <AppButton
            label="Hâlâ nemli"
            variant="ghost"
            onPress={onStillMoist}
            disabled={isBusy}
            style={styles.actionGhost}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    padding: 16,
    marginBottom: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  info: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  nickname: {
    fontFamily: fonts.heading,
    fontSize: 18,
  },
  species: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
  },
  status: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    lineHeight: 18,
  },
  checkHint: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
  },
  sensorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    marginTop: 2,
    marginBottom: 2,
  },
  sensorPillText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  sensorMuted: {
    fontFamily: fonts.body,
    fontSize: 11,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  actionPrimary: {
    flex: 1,
  },
  actionGhost: {
    flex: 1,
  },
});
