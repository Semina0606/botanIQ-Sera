import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { AppButton } from './AppButton';

interface OfflineBannerProps {
  isOffline: boolean;
}

export function OfflineBanner({ isOffline }: OfflineBannerProps) {
  const colors = useThemeColors();
  if (!isOffline) return null;

  return (
    <View
      style={[styles.banner, { backgroundColor: colors.warningBg }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Ionicons name="cloud-offline-outline" size={18} color={colors.warningInk} />
      <Text style={[styles.bannerText, { color: colors.warningInk }]}>
        İnternet bağlantısı yok. Bağlandığında verilerin güncellenecek.
      </Text>
    </View>
  );
}

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = 'Yükleniyor...' }: LoadingStateProps) {
  const colors = useThemeColors();
  return (
    <View style={styles.centered} accessibilityRole="progressbar">
      <ActivityIndicator size="large" color={colors.leaf} />
      <Text style={[styles.stateText, { color: colors.muted }]}>{message}</Text>
    </View>
  );
}

export function SkeletonCard() {
  const colors = useThemeColors();
  const [reduceMotion, setReduceMotion] = useState(false);
  const opacity = useSharedValue(0.55);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion
    );
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 0.7;
      return;
    }
    opacity.value = withRepeat(withTiming(1, { duration: 850 }), -1, true);
  }, [reduceMotion, opacity]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[styles.skeletonCard, { backgroundColor: colors.card }, pulseStyle]}
      accessibilityRole="progressbar"
      accessibilityLabel="Yükleniyor"
    >
      <View style={[styles.skeletonPot, { backgroundColor: colors.skeleton }]} />
      <View style={styles.skeletonLines}>
        <View
          style={[
            styles.skeletonLine,
            styles.skeletonTitle,
            { backgroundColor: colors.skeleton },
          ]}
        />
        <View
          style={[
            styles.skeletonLine,
            styles.skeletonSub,
            { backgroundColor: colors.skeleton },
          ]}
        />
        <View
          style={[
            styles.skeletonLine,
            styles.skeletonShort,
            { backgroundColor: colors.skeleton },
          ]}
        />
      </View>
      <View style={[styles.skeletonRing, { backgroundColor: colors.skeleton }]} />
    </Animated.View>
  );
}

interface SkeletonListProps {
  count?: number;
}

export function SkeletonList({ count = 3 }: SkeletonListProps) {
  return (
    <View>
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonCard key={index} />
      ))}
    </View>
  );
}

interface EmptyStateProps {
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  illustration?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon = 'leaf-outline',
  illustration,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const colors = useThemeColors();
  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      {illustration ? (
        <View style={styles.illustrationWrap}>{illustration}</View>
      ) : (
        <View style={[styles.iconCircle, { backgroundColor: colors.waterSurface }]}>
          <Ionicons name={icon} size={26} color={colors.ink} />
        </View>
      )}
      <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
      <Text style={[styles.description, { color: colors.muted }]}>{description}</Text>
      {actionLabel && onAction ? (
        <AppButton label={actionLabel} onPress={onAction} style={styles.action} />
      ) : null}
    </View>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  const colors = useThemeColors();
  return (
    <View
      style={[styles.card, { backgroundColor: colors.dangerBg }]}
      accessibilityRole="alert"
    >
      <Ionicons name="alert-circle-outline" size={28} color={colors.danger} />
      <Text style={[styles.title, { color: colors.danger }]}>Bir sorun oluştu</Text>
      <Text style={[styles.description, { color: colors.ink }]}>{message}</Text>
      {onRetry ? (
        <AppButton
          label="Tekrar dene"
          variant="ghost"
          onPress={onRetry}
          style={styles.action}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    marginBottom: 14,
  },
  bannerText: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    lineHeight: 18,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  stateText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    textAlign: 'center',
  },
  skeletonCard: {
    borderRadius: 24,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  skeletonPot: {
    width: 60,
    height: 72,
    borderRadius: 18,
  },
  skeletonLines: {
    flex: 1,
    gap: 8,
  },
  skeletonLine: {
    height: 12,
    borderRadius: 6,
  },
  skeletonTitle: {
    width: '62%',
    height: 16,
  },
  skeletonSub: {
    width: '85%',
  },
  skeletonShort: {
    width: '45%',
  },
  skeletonRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  card: {
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    marginBottom: 12,
  },
  illustrationWrap: {
    marginBottom: 12,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 19,
    lineHeight: 25,
    textAlign: 'center',
    marginBottom: 6,
  },
  description: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  action: {
    marginTop: 14,
    minWidth: 160,
  },
});
