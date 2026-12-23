import { onValue, push, ref, remove, set, update } from 'firebase/database';
import {
  type Plant,
  plantSchema,
  type SensorReading,
  sensorReadingSchema,
  type WaterLogEntry,
  waterLogSchema,
} from '../types/plant';
import { DAY_MS, STILL_MOIST_SNOOZE_DAYS } from '../utils/plantSchedule';
import { getFirebaseDb } from './firebase';

function requireDb() {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firebase veritabanı yapılandırılmamış.');
  }
  return db;
}

export interface CreatePlantInput {
  speciesId: string;
  nickname: string;
  intervalDays: number;
  lastWateredAt: number | null;
}

export interface UpdatePlantInput {
  nickname?: string;
  intervalDays?: number;
  moistureThreshold?: number | null;
}

export function subscribeUserPlants(
  uid: string,
  onData: (plants: Plant[]) => void,
  onError: (error: Error) => void
): () => void {
  const db = getFirebaseDb();
  if (!db) {
    onData([]);
    return () => {};
  }

  const plantsRef = ref(db, `users/${uid}/plants`);
  return onValue(
    plantsRef,
    (snapshot) => {
      const val = snapshot.val() as Record<string, unknown> | null;
      if (!val || typeof val !== 'object') {
        onData([]);
        return;
      }

      const parsed: Plant[] = [];
      for (const [id, raw] of Object.entries(val)) {
        if (!raw || typeof raw !== 'object') continue;
        const rawObj = raw as Record<string, unknown>;
        const result = plantSchema.safeParse({
          id,
          speciesId: rawObj.speciesId,
          nickname: rawObj.nickname,
          intervalDays: rawObj.intervalDays,
          lastWateredAt: rawObj.lastWateredAt ?? null,
          snoozedUntil: rawObj.snoozedUntil ?? null,
          moistureThreshold: rawObj.moistureThreshold ?? null,
          createdAt: rawObj.createdAt,
        });
        if (result.success) {
          parsed.push(result.data);
        }
      }

      parsed.sort((a, b) => a.createdAt - b.createdAt);
      onData(parsed);
    },
    (error) => {
      onError(error);
    }
  );
}

export function subscribeUserLogs(
  uid: string,
  onData: (logsByPlant: Record<string, WaterLogEntry[]>) => void,
  onError: (error: Error) => void
): () => void {
  const db = getFirebaseDb();
  if (!db) {
    onData({});
    return () => {};
  }

  const logsRef = ref(db, `users/${uid}/logs`);
  return onValue(
    logsRef,
    (snapshot) => {
      const val = snapshot.val() as Record<string, unknown> | null;
      if (!val || typeof val !== 'object') {
        onData({});
        return;
      }

      const resultMap: Record<string, WaterLogEntry[]> = {};
      for (const [plantId, plantLogsRaw] of Object.entries(val)) {
        if (!plantLogsRaw || typeof plantLogsRaw !== 'object') continue;
        const entries: WaterLogEntry[] = [];
        for (const [logId, rawEntry] of Object.entries(
          plantLogsRaw as Record<string, unknown>
        )) {
          const parsed = waterLogSchema.safeParse(rawEntry);
          if (parsed.success) {
            entries.push({ id: logId, ...parsed.data });
          }
        }
        entries.sort((a, b) => b.at - a.at);
        resultMap[plantId] = entries;
      }

      onData(resultMap);
    },
    (error) => {
      onError(error);
    }
  );
}

export function subscribeUserSensors(
  uid: string,
  onData: (sensorsByPlant: Record<string, SensorReading>) => void,
  onError: (error: Error) => void
): () => void {
  const db = getFirebaseDb();
  if (!db) {
    onData({});
    return () => {};
  }

  const sensorsRef = ref(db, `sensors/${uid}`);
  return onValue(
    sensorsRef,
    (snapshot) => {
      const val = snapshot.val() as Record<string, unknown> | null;
      if (!val || typeof val !== 'object') {
        onData({});
        return;
      }

      const resultMap: Record<string, SensorReading> = {};
      for (const [plantId, rawReading] of Object.entries(val)) {
        if (!rawReading || typeof rawReading !== 'object') continue;
        const parsed = sensorReadingSchema.safeParse(rawReading);
        if (parsed.success) {
          resultMap[plantId] = parsed.data;
        }
      }

      onData(resultMap);
    },
    (error) => {
      onError(error);
    }
  );
}

export async function createPlant(
  uid: string,
  input: CreatePlantInput
): Promise<string> {
  const db = requireDb();
  const plantsRef = ref(db, `users/${uid}/plants`);
  const newPlantRef = push(plantsRef);
  const plantId = newPlantRef.key;
  if (!plantId) {
    throw new Error('Bitki kimliği oluşturulamadı.');
  }

  const now = Date.now();
  const cleanNickname = input.nickname.trim();
  const cleanInterval = Math.max(1, Math.min(60, Math.round(input.intervalDays)));

  await set(newPlantRef, {
    speciesId: input.speciesId,
    nickname: cleanNickname,
    intervalDays: cleanInterval,
    lastWateredAt: input.lastWateredAt,
    snoozedUntil: null,
    createdAt: now,
  });

  if (input.lastWateredAt !== null) {
    const logRef = push(ref(db, `users/${uid}/logs/${plantId}`));
    await set(logRef, {
      at: input.lastWateredAt,
      type: 'watered',
    });
  }

  return plantId;
}

export async function updatePlant(
  uid: string,
  plantId: string,
  patch: UpdatePlantInput
): Promise<void> {
  const db = requireDb();
  const payload: Record<string, unknown> = {};
  if (patch.nickname !== undefined) {
    payload.nickname = patch.nickname.trim();
  }
  if (patch.intervalDays !== undefined) {
    payload.intervalDays = Math.max(1, Math.min(60, Math.round(patch.intervalDays)));
  }
  if (patch.moistureThreshold !== undefined) {
    payload.moistureThreshold =
      patch.moistureThreshold === null
        ? null
        : Math.max(5, Math.min(80, Math.round(patch.moistureThreshold)));
  }
  if (Object.keys(payload).length === 0) return;

  await update(ref(db, `users/${uid}/plants/${plantId}`), payload);
}

export async function removePlant(uid: string, plantId: string): Promise<void> {
  const db = requireDb();
  await Promise.all([
    remove(ref(db, `users/${uid}/plants/${plantId}`)),
    remove(ref(db, `users/${uid}/logs/${plantId}`)),
    remove(ref(db, `sensors/${uid}/${plantId}`)),
  ]);
}

export async function markPlantWatered(
  uid: string,
  plantId: string,
  at: number = Date.now()
): Promise<void> {
  const db = requireDb();
  const logRef = push(ref(db, `users/${uid}/logs/${plantId}`));
  await Promise.all([
    update(ref(db, `users/${uid}/plants/${plantId}`), {
      lastWateredAt: at,
      snoozedUntil: null,
    }),
    set(logRef, {
      at,
      type: 'watered',
    }),
  ]);
}

export async function markPlantStillMoist(
  uid: string,
  plantId: string,
  at: number = Date.now()
): Promise<void> {
  const db = requireDb();
  const snoozedUntil = at + STILL_MOIST_SNOOZE_DAYS * DAY_MS;
  const logRef = push(ref(db, `users/${uid}/logs/${plantId}`));
  await Promise.all([
    update(ref(db, `users/${uid}/plants/${plantId}`), {
      snoozedUntil,
    }),
    set(logRef, {
      at,
      type: 'stillMoist',
    }),
  ]);
}
