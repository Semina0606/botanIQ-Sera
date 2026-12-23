import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { ref, set } from 'firebase/database';
import { Platform } from 'react-native';
import dailyFacts from '../../veri/gunluk-bilgiler.json';
import type { Plant } from '../types/plant';
import { DAY_MS, getNextCheckAt } from '../utils/plantSchedule';
import { getFirebaseDb } from './firebase';

export const CHANNEL_WATERING = 'sulama';
export const CHANNEL_DAILY_FACT = 'gunluk-bilgi';
export const MAX_SCHEDULED_NOTIFICATIONS = 60;
export const DAILY_FACT_HORIZON_DAYS = 30;

export type NotificationPermissionState = 'undetermined' | 'granted' | 'denied';

export interface NotificationPrefs {
  wateringEnabled: boolean;
  wateringHour: number;
  wateringMinute: number;
  dailyFactEnabled: boolean;
  dailyFactHour: number;
  dailyFactMinute: number;
}

let handlerConfigured = false;
let rescheduleQueue: Promise<void> = Promise.resolve();

export function configureNotificationHandler(): void {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync(CHANNEL_WATERING, {
    name: 'Sulama Hatırlatmaları',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    sound: 'default',
  });

  await Notifications.setNotificationChannelAsync(CHANNEL_DAILY_FACT, {
    name: 'Günlük Bitki Bilgileri',
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
  });
}

function mapPermissionStatus(
  settings: Notifications.NotificationPermissionsStatus
): NotificationPermissionState {
  if (settings.granted) return 'granted';
  if (settings.status === Notifications.PermissionStatus.DENIED) {
    return 'denied';
  }
  return 'undetermined';
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionState> {
  if (Platform.OS === 'web') return 'denied';
  try {
    const settings = await Notifications.getPermissionsAsync();
    return mapPermissionStatus(settings);
  } catch {
    return 'undetermined';
  }
}

export async function requestNotificationPermissions(): Promise<NotificationPermissionState> {
  if (Platform.OS === 'web') return 'denied';
  try {
    await ensureNotificationChannels();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return 'granted';
    const requested = await Notifications.requestPermissionsAsync();
    return mapPermissionStatus(requested);
  } catch {
    return 'denied';
  }
}

function buildDateAtTime(baseTimestamp: number, hour: number, minute: number): Date {
  const base = new Date(baseTimestamp);
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    hour,
    minute,
    0,
    0
  );
}

function startOfLocalDay(timestamp: number): number {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

async function runRescheduleAll(
  plants: Plant[],
  prefs: NotificationPrefs
): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    return;
  }

  const permission = await getNotificationPermissionStatus();
  if (permission !== 'granted') return;

  await ensureNotificationChannels();

  const nowMs = Date.now();
  const minFutureMs = nowMs + 30_000;
  let scheduledCount = 0;

  if (prefs.wateringEnabled && plants.length > 0) {
    const sortedPlants = [...plants].sort(
      (a, b) => getNextCheckAt(a) - getNextCheckAt(b)
    );

    for (const plant of sortedPlants) {
      if (scheduledCount >= MAX_SCHEDULED_NOTIFICATIONS) break;

      const nextCheckAt = getNextCheckAt(plant);
      let triggerDate = buildDateAtTime(
        nextCheckAt,
        prefs.wateringHour,
        prefs.wateringMinute
      );

      if (triggerDate.getTime() <= minFutureMs) {
        const tomorrow = buildDateAtTime(
          nowMs + DAY_MS,
          prefs.wateringHour,
          prefs.wateringMinute
        );
        triggerDate = tomorrow;
      }

      try {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Sulama kontrolü',
            body: `${plant.nickname}'ini sulama zamanı. Önce toprağa parmağını batır.`,
            sound: true,
            data: {
              type: 'watering',
              plantId: plant.id,
            },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: triggerDate,
            channelId: CHANNEL_WATERING,
          },
        });
        scheduledCount += 1;
      } catch {
        // Tek bir bitki planlaması başarısız olursa diğerlerini engelleme.
      }
    }
  }

  if (prefs.dailyFactEnabled && dailyFacts.length > 0) {
    for (
      let dayOffset = 0;
      dayOffset < DAILY_FACT_HORIZON_DAYS &&
      scheduledCount < MAX_SCHEDULED_NOTIFICATIONS;
      dayOffset += 1
    ) {
      const targetDate = buildDateAtTime(
        nowMs + dayOffset * DAY_MS,
        prefs.dailyFactHour,
        prefs.dailyFactMinute
      );

      if (targetDate.getTime() <= minFutureMs) {
        continue;
      }

      const dayIndex = Math.floor(
        startOfLocalDay(targetDate.getTime()) / DAY_MS
      );
      const fact = dailyFacts[((dayIndex % dailyFacts.length) + dailyFacts.length) % dailyFacts.length];
      if (!fact) continue;

      try {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: fact.baslik,
            body: fact.metin,
            sound: true,
            data: {
              type: 'daily-fact',
              factId: fact.id,
            },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: targetDate,
            channelId: CHANNEL_DAILY_FACT,
          },
        });
        scheduledCount += 1;
      } catch {
        // Planlama hatasında döngüyü sürdür.
      }
    }
  }
}

export function rescheduleAll(
  plants: Plant[],
  prefs: NotificationPrefs
): Promise<void> {
  rescheduleQueue = rescheduleQueue
    .then(() => runRescheduleAll(plants, prefs))
    .catch(() => {
      // Kuyruğun sonraki çağrılarda kilitlenmesini önle.
    });
  return rescheduleQueue;
}

export async function sendTestNotification(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  const status = await requestNotificationPermissions();
  if (status !== 'granted') return false;

  await ensureNotificationChannels();

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'BotanIQ test bildirimi',
        body: 'Bildirimler sorunsuz çalışıyor. Bitkilerin güvende!',
        sound: true,
        data: { type: 'test' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 3,
        repeats: false,
        channelId: CHANNEL_WATERING,
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function registerAndSavePushToken(
  uid: string
): Promise<string | null> {
  if (Platform.OS === 'web' || !uid) return null;

  const permission = await getNotificationPermissionStatus();
  if (permission !== 'granted') return null;

  await ensureNotificationChannels();

  const extra = Constants.expoConfig?.extra as
    | { eas?: { projectId?: string } }
    | undefined;
  const projectId =
    extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;

  if (!projectId) {
    // EAS projectId yalnızca development/production build'lerde tanımlı olur.
    return null;
  }

  try {
    const tokenResult = await Notifications.getExpoPushTokenAsync({ projectId });
    const token = tokenResult.data;
    if (!token) return null;

    const db = getFirebaseDb();
    if (db) {
      await set(ref(db, `users/${uid}/pushToken`), {
        token,
        platform: Platform.OS,
        updatedAt: Date.now(),
      });
    }
    return token;
  } catch {
    return null;
  }
}
