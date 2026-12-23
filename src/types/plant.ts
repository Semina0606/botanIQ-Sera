import { z } from 'zod';

export const CUSTOM_SPECIES_ID = 'custom';

export interface PlantSpecies {
  id: string;
  ad: string;
  aralikGun: number;
  kontrol: string;
  isik: string;
  azSuBelirtisi: string;
  fazlaSuBelirtisi: string;
  evcilUyari: string | null;
}

export const waterLogTypeSchema = z.enum(['watered', 'stillMoist']);
export type WaterLogType = z.infer<typeof waterLogTypeSchema>;

export const waterLogSchema = z.object({
  at: z.number().int().nonnegative(),
  type: waterLogTypeSchema,
});
export type WaterLog = z.infer<typeof waterLogSchema>;

export interface WaterLogEntry extends WaterLog {
  id: string;
}

export const plantSchema = z.object({
  id: z.string().min(1),
  speciesId: z.string().min(1),
  nickname: z.string().min(1, 'Bitkine kısa bir isim ver.').max(60, 'İsim en fazla 60 karakter olabilir.'),
  intervalDays: z.number().int().min(1).max(60),
  lastWateredAt: z.number().int().nonnegative().nullable(),
  snoozedUntil: z.number().int().nonnegative().nullable().optional(),
  moistureThreshold: z.number().int().min(5).max(80).nullable().optional(),
  createdAt: z.number().int().nonnegative(),
});
export type Plant = z.infer<typeof plantSchema>;

export const sensorReadingSchema = z.object({
  moisture: z.number().min(0).max(100).nullable(),
  temp: z.number().min(-40).max(80).nullable().optional(),
  humidity: z.number().min(0).max(100).nullable().optional(),
  updatedAt: z.number().int().nonnegative(),
});
export type SensorReading = z.infer<typeof sensorReadingSchema>;

export const authCredentialsSchema = z.object({
  email: z.string().trim().email('Geçerli bir e-posta adresi yaz.'),
  password: z.string().min(6, 'Şifre en az 6 karakter olmalı.'),
});
export type AuthCredentials = z.infer<typeof authCredentialsSchema>;

export const emailOnlySchema = z.object({
  email: z.string().trim().email('Geçerli bir e-posta adresi yaz.'),
});
export type EmailOnly = z.infer<typeof emailOnlySchema>;

export const leafAnalysisResultSchema = z.object({
  id: z.string().min(1),
  plantId: z.string().optional(),
  summary: z.string().min(1),
  observations: z.array(z.string()).default([]),
  suggestions: z.array(z.string()).default([]),
  disclaimer: z.string().min(1),
  isDemo: z.boolean().default(false),
  createdAt: z.number().int().nonnegative(),
});
export type LeafAnalysisResult = z.infer<typeof leafAnalysisResultSchema>;
