import { User } from 'firebase/auth';
import { create } from 'zustand';
import {
  deleteCurrentAccountAndData,
  sendResetPassword,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
  subscribeAuthState,
} from '../services/authService';
import { isFirebaseConfigured } from '../utils/env';
import { mapFirebaseAuthError } from '../utils/firebaseErrors';

interface AuthState {
  user: User | null;
  isInitializing: boolean;
  isBusy: boolean;
  isConfigured: boolean;
  errorMessage: string | null;
  infoMessage: string | null;
  clearMessages: () => void;
  startAuthListener: () => () => void;
  signIn: (email: string, password: string) => Promise<boolean>;
  signUp: (email: string, password: string) => Promise<boolean>;
  resetPassword: (email: string) => Promise<boolean>;
  signOut: () => Promise<boolean>;
  deleteAccount: () => Promise<boolean>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isInitializing: true,
  isBusy: false,
  isConfigured: isFirebaseConfigured,
  errorMessage: null,
  infoMessage: null,

  clearMessages: () => set({ errorMessage: null, infoMessage: null }),

  startAuthListener: () => {
    if (!isFirebaseConfigured) {
      set({ user: null, isInitializing: false, isConfigured: false });
      return () => {};
    }

    const unsubscribe = subscribeAuthState((user) => {
      set({ user, isInitializing: false, isConfigured: true });
    });

    return unsubscribe;
  },

  signIn: async (email, password) => {
    set({ isBusy: true, errorMessage: null, infoMessage: null });
    try {
      const user = await signInWithEmail(email, password);
      set({ user, isBusy: false });
      return true;
    } catch (error) {
      set({ isBusy: false, errorMessage: mapFirebaseAuthError(error) });
      return false;
    }
  },

  signUp: async (email, password) => {
    set({ isBusy: true, errorMessage: null, infoMessage: null });
    try {
      const user = await signUpWithEmail(email, password);
      set({ user, isBusy: false });
      return true;
    } catch (error) {
      set({ isBusy: false, errorMessage: mapFirebaseAuthError(error) });
      return false;
    }
  },

  resetPassword: async (email) => {
    set({ isBusy: true, errorMessage: null, infoMessage: null });
    try {
      await sendResetPassword(email);
      set({
        isBusy: false,
        infoMessage: 'Şifre sıfırlama bağlantısı e-posta adresine gönderildi.',
      });
      return true;
    } catch (error) {
      set({ isBusy: false, errorMessage: mapFirebaseAuthError(error) });
      return false;
    }
  },

  signOut: async () => {
    set({ isBusy: true, errorMessage: null, infoMessage: null });
    try {
      await signOutUser();
      set({ user: null, isBusy: false });
      return true;
    } catch (error) {
      set({ isBusy: false, errorMessage: mapFirebaseAuthError(error) });
      return false;
    }
  },

  deleteAccount: async () => {
    set({ isBusy: true, errorMessage: null, infoMessage: null });
    try {
      await deleteCurrentAccountAndData();
      set({
        user: null,
        isBusy: false,
        infoMessage: 'Hesabın ve uygulama verilerin silindi.',
      });
      return true;
    } catch (error) {
      set({ isBusy: false, errorMessage: mapFirebaseAuthError(error) });
      return false;
    }
  },
}));
