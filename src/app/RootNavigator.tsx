import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  createNavigationContainerRef,
  DefaultTheme,
  NavigationContainer,
  type Theme,
} from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LoadingState } from '../components/ScreenState';
import { AuthScreen } from '../features/auth/AuthScreen';
import { DiscoverScreen } from '../features/discover/DiscoverScreen';
import { PlantsScreen } from '../features/plants/PlantsScreen';
import { SettingsScreen } from '../features/settings/SettingsScreen';
import { TodayScreen } from '../features/today/TodayScreen';
import {
  registerAndSavePushToken,
  rescheduleAll,
} from '../services/notificationService';
import { useAuthStore } from '../stores/useAuthStore';
import { useNotificationStore } from '../stores/useNotificationStore';
import { usePlantStore } from '../stores/usePlantStore';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';

export type MainTabParamList = {
  Today: undefined;
  Plants: undefined;
  Discover: undefined;
  Settings: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();
const navigationRef = createNavigationContainerRef<MainTabParamList>();

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function getTabIcon(routeName: keyof MainTabParamList, focused: boolean): IconName {
  switch (routeName) {
    case 'Today':
      return focused ? 'sunny' : 'sunny-outline';
    case 'Plants':
      return focused ? 'leaf' : 'leaf-outline';
    case 'Discover':
      return focused ? 'compass' : 'compass-outline';
    case 'Settings':
      return focused ? 'settings' : 'settings-outline';
  }
}

export function RootNavigator() {
  const colors = useThemeColors();
  const user = useAuthStore((s) => s.user);
  const isInitializing = useAuthStore((s) => s.isInitializing);
  const startPlantSync = usePlantStore((s) => s.startPlantSync);
  const clearPlants = usePlantStore((s) => s.clearPlants);
  const plants = usePlantStore((s) => s.plants);

  const hydrateNotifications = useNotificationStore((s) => s.hydrate);
  const refreshPermissionStatus = useNotificationStore(
    (s) => s.refreshPermissionStatus
  );
  const setPendingPlantId = useNotificationStore((s) => s.setPendingPlantId);
  const pendingPlantId = useNotificationStore((s) => s.pendingPlantId);
  const isNotifHydrated = useNotificationStore((s) => s.isHydrated);
  const permissionStatus = useNotificationStore((s) => s.permissionStatus);
  const wateringEnabled = useNotificationStore((s) => s.wateringEnabled);
  const wateringHour = useNotificationStore((s) => s.wateringHour);
  const wateringMinute = useNotificationStore((s) => s.wateringMinute);
  const dailyFactEnabled = useNotificationStore((s) => s.dailyFactEnabled);
  const dailyFactHour = useNotificationStore((s) => s.dailyFactHour);
  const dailyFactMinute = useNotificationStore((s) => s.dailyFactMinute);

  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    void hydrateNotifications();
  }, [hydrateNotifications]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshPermissionStatus();
      }
    });
    return () => sub.remove();
  }, [refreshPermissionStatus]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const handleResponse = (
      response: Notifications.NotificationResponse | null
    ) => {
      const data = response?.notification.request.content.data as
        | { plantId?: unknown }
        | undefined;
      if (typeof data?.plantId === 'string' && data.plantId.length > 0) {
        setPendingPlantId(data.plantId);
        if (navigationRef.isReady()) {
          navigationRef.navigate('Plants');
        }
      }
    };

    void Notifications.getLastNotificationResponseAsync().then(handleResponse);
    const subscription =
      Notifications.addNotificationResponseReceivedListener(handleResponse);

    return () => subscription.remove();
  }, [setPendingPlantId]);

  useEffect(() => {
    if (user && pendingPlantId && navigationRef.isReady()) {
      navigationRef.navigate('Plants');
    }
  }, [user, pendingPlantId]);

  useEffect(() => {
    if (!isNotifHydrated) return;
    if (!user) {
      void rescheduleAll([], {
        wateringEnabled: false,
        wateringHour,
        wateringMinute,
        dailyFactEnabled: false,
        dailyFactHour,
        dailyFactMinute,
      });
      return;
    }

    void rescheduleAll(plants, {
      wateringEnabled,
      wateringHour,
      wateringMinute,
      dailyFactEnabled,
      dailyFactHour,
      dailyFactMinute,
    });
  }, [
    user,
    isNotifHydrated,
    plants,
    permissionStatus,
    wateringEnabled,
    wateringHour,
    wateringMinute,
    dailyFactEnabled,
    dailyFactHour,
    dailyFactMinute,
  ]);

  useEffect(() => {
    if (!user || !isNotifHydrated || permissionStatus !== 'granted') return;
    void registerAndSavePushToken(user.uid);
  }, [user, isNotifHydrated, permissionStatus]);

  useEffect(() => {
    if (!user) {
      clearPlants();
      return;
    }
    const unsub = startPlantSync(user.uid);
    return unsub;
  }, [user, startPlantSync, clearPlants]);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion
    );
    return () => subscription.remove();
  }, []);

  if (isInitializing) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <LoadingState message="Oturum kontrol ediliyor..." />
      </SafeAreaView>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const navigationTheme: Theme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: colors.bg,
      card: colors.card,
      text: colors.ink,
      border: colors.border,
      primary: colors.leaf,
    },
  };

  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          animation: reduceMotion ? 'none' : 'fade',
          tabBarActiveTintColor: colors.leaf,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            minHeight: 64,
            paddingTop: 6,
            paddingBottom: 8,
          },
          tabBarItemStyle: {
            minHeight: 48,
          },
          tabBarLabelStyle: {
            fontFamily: fonts.bodySemiBold,
            fontSize: 12,
          },
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={getTabIcon(route.name, focused)}
              size={size}
              color={color}
            />
          ),
        })}
      >
        <Tab.Screen
          name="Today"
          component={TodayScreen}
          options={{ title: 'Bugün' }}
        />
        <Tab.Screen
          name="Plants"
          component={PlantsScreen}
          options={{ title: 'Bitkilerim' }}
        />
        <Tab.Screen
          name="Discover"
          component={DiscoverScreen}
          options={{ title: 'Keşfet' }}
        />
        <Tab.Screen
          name="Settings"
          component={SettingsScreen}
          options={{ title: 'Ayarlar' }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
