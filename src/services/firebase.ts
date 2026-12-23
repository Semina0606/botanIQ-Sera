import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  initializeAuth,
  type Persistence,
} from 'firebase/auth';
import { Database, getDatabase } from 'firebase/database';
import { firebaseEnvConfig, isFirebaseConfigured } from '../utils/env';

type ReactNativePersistenceFactory = (storage: typeof AsyncStorage) => Persistence;

function getReactNativePersistenceSafe(): Persistence | null {
  try {
    // Firebase v10+ ships getReactNativePersistence in the RN bundle entry.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const authModule = require('firebase/auth') as {
      getReactNativePersistence?: ReactNativePersistenceFactory;
    };
    if (typeof authModule.getReactNativePersistence === 'function') {
      return authModule.getReactNativePersistence(AsyncStorage);
    }
  } catch {
    return null;
  }
  return null;
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Database | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null;
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseEnvConfig);
  }
  return appInstance;
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!authInstance) {
    const persistence = getReactNativePersistenceSafe();
    if (persistence) {
      try {
        authInstance = initializeAuth(app, { persistence });
      } catch {
        authInstance = getAuth(app);
      }
    } else {
      authInstance = getAuth(app);
    }
  }
  return authInstance;
}

export function getFirebaseDb(): Database | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!dbInstance) {
    dbInstance = getDatabase(app);
  }
  return dbInstance;
}
