import type { Plant, WaterLogEntry } from '../types/plant';

export const DAY_MS = 86_400_000;
export const STILL_MOIST_SNOOZE_DAYS = 2;

/**
 * Kasım (10), Aralık (11), Ocak (0), Şubat (1), Mart (2) aylarında
 * bitkiler daha az su tüketir; sulama aralığı yaklaşık 1,5 ile çarpılır.
 */
export function isWinterSeason(date: Date = new Date()): boolean {
  const month = date.getMonth();
  return month >= 10 || month <= 2;
}

export function getEffectiveIntervalDays(
  baseIntervalDays: number,
  date: Date = new Date()
): number {
  const safeBase = Math.max(1, Math.round(baseIntervalDays));
  if (isWinterSeason(date)) {
    return Math.max(1, Math.round(safeBase * 1.5));
  }
  return safeBase;
}

function startOfLocalDay(timestamp: number): number {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function getNextCheckAt(plant: Plant, now: Date = new Date()): number {
  const effectiveDays = getEffectiveIntervalDays(plant.intervalDays, now);
  const baseNext =
    plant.lastWateredAt === null
      ? plant.createdAt
      : plant.lastWateredAt + effectiveDays * DAY_MS;

  if (plant.snoozedUntil != null && plant.snoozedUntil > baseNext) {
    return plant.snoozedUntil;
  }
  return baseNext;
}

export function getDaysUntilCheck(plant: Plant, now: Date = new Date()): number {
  const nextCheckAt = getNextCheckAt(plant, now);
  const diff = startOfLocalDay(nextCheckAt) - startOfLocalDay(now.getTime());
  return Math.round(diff / DAY_MS);
}

export function isPlantDue(plant: Plant, now: Date = new Date()): boolean {
  return getDaysUntilCheck(plant, now) <= 0;
}

/**
 * Son sulamadan bu yana üst üste kaç kez "Toprak hâlâ nemli" işaretlendiğini hesaplar.
 * Loglar kronolojik veya ters kronolojik olabilir; en yeniden eskiye sıralanarak sayılır.
 */
export function getConsecutiveStillMoistCount(logs: WaterLogEntry[]): number {
  if (logs.length === 0) return 0;
  const sorted = [...logs].sort((a, b) => b.at - a.at);
  let count = 0;
  for (const entry of sorted) {
    if (entry.type === 'stillMoist') {
      count += 1;
    } else {
      break;
    }
  }
  return count;
}

export function formatShortDate(timestamp: number): string {
  const d = new Date(timestamp);
  const day = d.getDate();
  const months = [
    'Oca',
    'Şub',
    'Mar',
    'Nis',
    'May',
    'Haz',
    'Tem',
    'Ağu',
    'Eyl',
    'Eki',
    'Kas',
    'Ara',
  ];
  const month = months[d.getMonth()] ?? '';
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${month}, ${hours}:${mins}`;
}

export function formatCheckStatusText(plant: Plant, now: Date = new Date()): string {
  const days = getDaysUntilCheck(plant, now);
  if (plant.lastWateredAt === null && (plant.snoozedUntil == null || days <= 0)) {
    return 'Hemen toprak kontrolü önerilir';
  }
  if (days < 0) {
    return `Kontrol ${Math.abs(days)} gün gecikti`;
  }
  if (days === 0) {
    return 'Bugün toprak kontrolü zamanı';
  }
  if (days === 1) {
    return 'Yarın tekrar kontrol et';
  }
  return `${days} gün sonra tekrar kontrol et`;
}
