import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  configureNotificationHandler,
  ensureNotificationChannels,
  getNotificationPermissionStatus,
  type NotificationPermissionState,
  type NotificationPrefs,
  requestNotificationPermissions,
} from '../services/notificationService';

const STORAGE_KEY = 'botaniq_notification_prefs_v1';

interface StoredNotificationPrefs extends NotificationPrefs {
  promptDismissed: boolean;
}

const DEFAULT_PREFS: StoredNotificationPrefs = {
  wateringEnabled: true,
  wateringHour: 9,
  wateringMinute: 0,
  dailyFactEnabled: true,
  dailyFactHour: 18,
  dailyFactMinute: 0,
  promptDismissed: false,
};

interface NotificationState extends StoredNotificationPrefs {
  isHydrated: boolean;
  permissionStatus: NotificationPermissionState;
  pendingPlantId: string | null;
  hydrate: () => Promise<void>;
  refreshPermissionStatus: () => Promise<void>;
  requestPermission: () => Promise<boolean>;
  dismissPrompt: () => void;
  setWateringEnabled: (enabled: boolean) => void;
  setWateringTime: (hour: number, minute: number) => void;
  setDailyFactEnabled: (enabled: boolean) => void;
  setDailyFactTime: (hour: number, minute: number) => void;
  setPendingPlantId: (plantId: string | null) => void;
}

function clampHour(hour: number): number {
  return Math.max(0, Math.min(23, Math.round(hour)));
}

function clampMinute(minute: number): number {
  return Math.max(0, Math.min(59, Math.round(minute)));
}

async function persistPrefs(prefs: StoredNotificationPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Depolama hatası uygulamayı durdurmasın.
  }
}

function extractStored(state: NotificationState): StoredNotificationPrefs {
  return {
    wateringEnabled: state.wateringEnabled,
    wateringHour: state.wateringHour,
    wateringMinute: state.wateringMinute,
    dailyFactEnabled: state.dailyFactEnabled,
    dailyFactHour: state.dailyFactHour,
    dailyFactMinute: state.dailyFactMinute,
    promptDismissed: state.promptDismissed,
  };
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  ...DEFAULT_PREFS,
  isHydrated: false,
  permissionStatus: 'undetermined',
  pendingPlantId: null,

  hydrate: async () => {
    configureNotificationHandler();
    let loaded = DEFAULT_PREFS;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredNotificationPrefs>;
        loaded = {
          wateringEnabled:
            typeof parsed.wateringEnabled === 'boolean'
              ? parsed.wateringEnabled
              : DEFAULT_PREFS.wateringEnabled,
          wateringHour:
            typeof parsed.wateringHour === 'number'
              ? clampHour(parsed.wateringHour)
              : DEFAULT_PREFS.wateringHour,
          wateringMinute:
            typeof parsed.wateringMinute === 'number'
              ? clampMinute(parsed.wateringMinute)
              : DEFAULT_PREFS.wateringMinute,
          dailyFactEnabled:
            typeof parsed.dailyFactEnabled === 'boolean'
              ? parsed.dailyFactEnabled
              : DEFAULT_PREFS.dailyFactEnabled,
          dailyFactHour:
            typeof parsed.dailyFactHour === 'number'
              ? clampHour(parsed.dailyFactHour)
              : DEFAULT_PREFS.dailyFactHour,
          dailyFactMinute:
            typeof parsed.dailyFactMinute === 'number'
              ? clampMinute(parsed.dailyFactMinute)
              : DEFAULT_PREFS.dailyFactMinute,
          promptDismissed:
            typeof parsed.promptDismissed === 'boolean'
              ? parsed.promptDismissed
              : DEFAULT_PREFS.promptDismissed,
        };
      }
    } catch {
      loaded = DEFAULT_PREFS;
    }

    await ensureNotificationChannels();
    const permissionStatus = await getNotificationPermissionStatus();

    set({
      ...loaded,
      permissionStatus,
      isHydrated: true,
    });
  },

  refreshPermissionStatus: async () => {
    const permissionStatus = await getNotificationPermissionStatus();
    set({ permissionStatus });
  },

  requestPermission: async () => {
    const status = await requestNotificationPermissions();
    set({ permissionStatus: status, promptDismissed: true });
    void persistPrefs(extractStored(get()));
    return status === 'granted';
  },

  dismissPrompt: () => {
    set({ promptDismissed: true });
    void persistPrefs(extractStored(get()));
  },

  setWateringEnabled: (enabled) => {
    set({ wateringEnabled: enabled });
    void persistPrefs(extractStored(get()));
  },

  setWateringTime: (hour, minute) => {
    set({
      wateringHour: clampHour(hour),
      wateringMinute: clampMinute(minute),
    });
    void persistPrefs(extractStored(get()));
  },

  setDailyFactEnabled: (enabled) => {
    set({ dailyFactEnabled: enabled });
    void persistPrefs(extractStored(get()));
  },

  setDailyFactTime: (hour, minute) => {
    set({
      dailyFactHour: clampHour(hour),
      dailyFactMinute: clampMinute(minute),
    });
    void persistPrefs(extractStored(get()));
  },

  setPendingPlantId: (plantId) => {
    set({ pendingPlantId: plantId });
  },
}));
