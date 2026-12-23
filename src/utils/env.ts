export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export const firebaseEnvConfig: FirebaseEnvConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL ?? '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
};

export const isFirebaseConfigured: boolean = Boolean(
  firebaseEnvConfig.apiKey &&
    firebaseEnvConfig.authDomain &&
    firebaseEnvConfig.databaseURL &&
    firebaseEnvConfig.projectId &&
    firebaseEnvConfig.appId
);

export type AiMode = 'mock' | 'gateway';

const rawAiMode = (process.env.EXPO_PUBLIC_AI_MODE ?? 'mock').trim().toLowerCase();
export const aiMode: AiMode = rawAiMode === 'gateway' ? 'gateway' : 'mock';
