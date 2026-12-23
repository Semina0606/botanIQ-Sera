import { create } from 'zustand';
import {
  createPlant,
  type CreatePlantInput,
  markPlantStillMoist,
  markPlantWatered,
  removePlant,
  subscribeUserLogs,
  subscribeUserPlants,
  subscribeUserSensors,
  updatePlant,
  type UpdatePlantInput,
} from '../services/plantService';
import type { Plant, SensorReading, WaterLogEntry } from '../types/plant';

interface PlantState {
  plants: Plant[];
  logsByPlant: Record<string, WaterLogEntry[]>;
  sensorsByPlant: Record<string, SensorReading>;
  isLoading: boolean;
  isSaving: boolean;
  errorMessage: string | null;
  waterTriggers: Record<string, number>;
  startPlantSync: (uid: string) => () => void;
  clearPlants: () => void;
  clearError: () => void;
  addPlant: (uid: string, input: CreatePlantInput) => Promise<boolean>;
  editPlant: (
    uid: string,
    plantId: string,
    patch: UpdatePlantInput
  ) => Promise<boolean>;
  deletePlant: (uid: string, plantId: string) => Promise<boolean>;
  waterPlant: (uid: string, plantId: string) => Promise<boolean>;
  snoozeStillMoist: (uid: string, plantId: string) => Promise<boolean>;
}

export const usePlantStore = create<PlantState>((set) => ({
  plants: [],
  logsByPlant: {},
  sensorsByPlant: {},
  isLoading: false,
  isSaving: false,
  errorMessage: null,
  waterTriggers: {},

  startPlantSync: (uid) => {
    set({ isLoading: true, errorMessage: null });

    const unsubPlants = subscribeUserPlants(
      uid,
      (plants) => {
        set({ plants, isLoading: false, errorMessage: null });
      },
      (error) => {
        set({
          isLoading: false,
          errorMessage: error.message || 'Bitkiler yüklenemedi.',
        });
      }
    );

    const unsubLogs = subscribeUserLogs(
      uid,
      (logsByPlant) => {
        set({ logsByPlant });
      },
      () => {
        // Log okuma hatası bitki listesini engellemesin.
      }
    );

    const unsubSensors = subscribeUserSensors(
      uid,
      (sensorsByPlant) => {
        set({ sensorsByPlant });
      },
      () => {
        // Sensör okuma hatası bitki listesini engellemesin.
      }
    );

    return () => {
      unsubPlants();
      unsubLogs();
      unsubSensors();
    };
  },

  clearPlants: () =>
    set({
      plants: [],
      logsByPlant: {},
      sensorsByPlant: {},
      isLoading: false,
      isSaving: false,
      errorMessage: null,
      waterTriggers: {},
    }),

  clearError: () => set({ errorMessage: null }),

  addPlant: async (uid, input) => {
    set({ isSaving: true, errorMessage: null });
    try {
      await createPlant(uid, input);
      set({ isSaving: false });
      return true;
    } catch (error) {
      set({
        isSaving: false,
        errorMessage:
          error instanceof Error ? error.message : 'Bitki eklenemedi.',
      });
      return false;
    }
  },

  editPlant: async (uid, plantId, patch) => {
    set({ isSaving: true, errorMessage: null });
    try {
      await updatePlant(uid, plantId, patch);
      set({ isSaving: false });
      return true;
    } catch (error) {
      set({
        isSaving: false,
        errorMessage:
          error instanceof Error ? error.message : 'Bitki güncellenemedi.',
      });
      return false;
    }
  },

  deletePlant: async (uid, plantId) => {
    set({ isSaving: true, errorMessage: null });
    try {
      await removePlant(uid, plantId);
      set({ isSaving: false });
      return true;
    } catch (error) {
      set({
        isSaving: false,
        errorMessage:
          error instanceof Error ? error.message : 'Bitki silinemedi.',
      });
      return false;
    }
  },

  waterPlant: async (uid, plantId) => {
    set({ isSaving: true, errorMessage: null });
    try {
      await markPlantWatered(uid, plantId);
      set((state) => ({
        isSaving: false,
        waterTriggers: {
          ...state.waterTriggers,
          [plantId]: (state.waterTriggers[plantId] ?? 0) + 1,
        },
      }));
      return true;
    } catch (error) {
      set({
        isSaving: false,
        errorMessage:
          error instanceof Error ? error.message : 'Sulama kaydedilemedi.',
      });
      return false;
    }
  },

  snoozeStillMoist: async (uid, plantId) => {
    set({ isSaving: true, errorMessage: null });
    try {
      await markPlantStillMoist(uid, plantId);
      set({ isSaving: false });
      return true;
    } catch (error) {
      set({
        isSaving: false,
        errorMessage:
          error instanceof Error ? error.message : 'Erteleme kaydedilemedi.',
      });
      return false;
    }
  },
}));
