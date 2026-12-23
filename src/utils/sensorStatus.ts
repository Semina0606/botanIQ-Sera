import type { SensorReading } from '../types/plant';

export const SENSOR_STALE_MS = 10 * 60 * 1000;
export const DEFAULT_MOISTURE_THRESHOLD = 30;

export type SensorStateKind =
  | 'none'
  | 'stale'
  | 'disconnected'
  | 'thirsty'
  | 'ok';

export interface SensorStatus {
  kind: SensorStateKind;
  moisture: number | null;
  temp: number | null;
  humidity: number | null;
  updatedAt: number | null;
  threshold: number;
  isThirsty: boolean;
  isStale: boolean;
  isDisconnected: boolean;
  hasLiveMoisture: boolean;
}

export function getSensorStatus(
  reading: SensorReading | undefined,
  threshold?: number | null,
  nowMs: number = Date.now()
): SensorStatus {
  const effectiveThreshold =
    typeof threshold === 'number' && threshold >= 5 && threshold <= 80
      ? Math.round(threshold)
      : DEFAULT_MOISTURE_THRESHOLD;

  if (!reading) {
    return {
      kind: 'none',
      moisture: null,
      temp: null,
      humidity: null,
      updatedAt: null,
      threshold: effectiveThreshold,
      isThirsty: false,
      isStale: false,
      isDisconnected: false,
      hasLiveMoisture: false,
    };
  }

  const temp =
    typeof reading.temp === 'number' ? Math.round(reading.temp * 10) / 10 : null;
  const humidity =
    typeof reading.humidity === 'number' ? Math.round(reading.humidity) : null;
  const isStale = nowMs - reading.updatedAt > SENSOR_STALE_MS;

  if (isStale) {
    return {
      kind: 'stale',
      moisture: null,
      temp: null,
      humidity: null,
      updatedAt: reading.updatedAt,
      threshold: effectiveThreshold,
      isThirsty: false,
      isStale: true,
      isDisconnected: false,
      hasLiveMoisture: false,
    };
  }

  if (reading.moisture === null) {
    return {
      kind: 'disconnected',
      moisture: null,
      temp,
      humidity,
      updatedAt: reading.updatedAt,
      threshold: effectiveThreshold,
      isThirsty: false,
      isStale: false,
      isDisconnected: true,
      hasLiveMoisture: false,
    };
  }

  const moisture = Math.max(0, Math.min(100, Math.round(reading.moisture)));
  const isThirsty = moisture < effectiveThreshold;

  return {
    kind: isThirsty ? 'thirsty' : 'ok',
    moisture,
    temp,
    humidity,
    updatedAt: reading.updatedAt,
    threshold: effectiveThreshold,
    isThirsty,
    isStale: false,
    isDisconnected: false,
    hasLiveMoisture: true,
  };
}
