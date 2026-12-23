import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface WaterRingProps {
  daysLeft: number;
  intervalDays: number;
  size?: number;
}

export function WaterRing({ daysLeft, intervalDays, size = 58 }: WaterRingProps) {
  const colors = useThemeColors();
  const [reduceMotion, setReduceMotion] = useState(false);

  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const isDue = daysLeft <= 0;
  const safeInterval = Math.max(1, intervalDays);
  const clampedDays = Math.max(0, Math.min(safeInterval, daysLeft));
  const progress = isDue
    ? 1
    : Math.max(0.12, (safeInterval - clampedDays) / safeInterval);

  const animatedProgress = useSharedValue(progress);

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
      animatedProgress.value = progress;
    } else {
      animatedProgress.value = withTiming(progress, { duration: 500 });
    }
  }, [progress, reduceMotion, animatedProgress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - animatedProgress.value),
  }));

  const ringColor = isDue ? colors.sun : colors.water;
  const centerValue = isDue ? 'Bugün' : `${daysLeft}`;
  const centerSub = isDue ? 'kontrol' : 'gün';

  return (
    <View
      style={[styles.container, { width: size, height: size }]}
      accessible
      accessibilityLabel={
        isDue
          ? 'Bugün toprak kontrolü zamanı'
          : `Bir sonraki kontrole ${daysLeft} gün kaldı`
      }
    >
      <Svg width={size} height={size} style={styles.svg}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.waterSurface}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={ringColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeLinecap="round"
          fill="none"
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.labelWrap}>
        <Text
          style={[
            isDue ? styles.dueValue : styles.dayValue,
            { color: colors.ink },
          ]}
          numberOfLines={1}
        >
          {centerValue}
        </Text>
        <Text style={[styles.subLabel, { color: colors.muted }]} numberOfLines={1}>
          {centerSub}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  svg: {
    position: 'absolute',
  },
  labelWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  dayValue: {
    fontFamily: fonts.headingBold,
    fontSize: 16,
    lineHeight: 18,
  },
  dueValue: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    lineHeight: 13,
  },
  subLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    lineHeight: 12,
  },
});
