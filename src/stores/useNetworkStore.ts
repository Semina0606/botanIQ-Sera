import NetInfo from '@react-native-community/netinfo';
import { create } from 'zustand';

interface NetworkState {
  isOffline: boolean;
  startNetworkListener: () => () => void;
}

export const useNetworkStore = create<NetworkState>((set) => ({
  isOffline: false,

  startNetworkListener: () => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const offline = state.isConnected === false || state.isInternetReachable === false;
      set({ isOffline: offline });
    });
    return unsubscribe;
  },
}));
