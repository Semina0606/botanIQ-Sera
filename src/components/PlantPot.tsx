import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { useThemeColors } from '../theme/colors';

const AnimatedG = Animated.createAnimatedComponent(G);

interface PlantPotProps {
  isThirsty?: boolean;
  waterTrigger?: number;
  size?: number;
  accessibilityLabel?: string;
}

export function PlantPot({
  isThirsty = false,
  waterTrigger = 0,
  size = 84,
  accessibilityLabel,
}: PlantPotProps) {
  const colors = useThemeColors();
  const [reduceMotion, setReduceMotion] = useState(false);
  const prevThirsty = useRef(isThirsty);
  const prevTrigger = useRef(waterTrigger);

  const droopProgress = useSharedValue(isThirsty ? 1 : 0);
  const dropY = useSharedValue(0);
  const dropOpacity = useSharedValue(0);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion
    );
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const target = isThirsty ? 1 : 0;
    if (reduceMotion) {
      droopProgress.value = target;
    } else {
      droopProgress.value = withSpring(target, {
        damping: 12,
        stiffness: 120,
      });
    }
  }, [isThirsty, reduceMotion, droopProgress]);

  useEffect(() => {
    const justWatered =
      (prevThirsty.current && !isThirsty) || waterTrigger > prevTrigger.current;
    prevThirsty.current = isThirsty;
    prevTrigger.current = waterTrigger;

    if (!justWatered) return;

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (reduceMotion) return;

    dropY.value = 0;
    dropOpacity.value = 0;

    dropOpacity.value = withSequence(
      withTiming(1, { duration: 120 }),
      withTiming(1, { duration: 420 }),
      withTiming(0, { duration: 180 })
    );
    dropY.value = withTiming(46, {
      duration: 720,
      easing: Easing.in(Easing.quad),
    });
  }, [isThirsty, waterTrigger, reduceMotion, dropY, dropOpacity]);

  const leftLeafProps = useAnimatedProps(() => {
    const angle = -42 * droopProgress.value;
    return {
      transform: [
        { translateX: 42 },
        { translateY: 50 },
        { rotate: `${angle}deg` },
        { translateX: -42 },
        { translateY: -50 },
      ],
    };
  });

  const rightLeafProps = useAnimatedProps(() => {
    const angle = 42 * droopProgress.value;
    return {
      transform: [
        { translateX: 42 },
        { translateY: 50 },
        { rotate: `${angle}deg` },
        { translateX: -42 },
        { translateY: -50 },
      ],
    };
  });

  const dropletProps = useAnimatedProps(() => ({
    opacity: dropOpacity.value,
    transform: [{ translateY: dropY.value }],
  }));

  const height = Math.round((size * 104) / 84);
  const stemColor = colors.isDark ? '#8BD45A' : colors.leaf;
  const leftLeafColor = colors.isDark ? '#9CE063' : '#2C8256';
  const rightLeafColor = colors.isDark ? colors.leaf : '#4DA468';

  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
      style={{ width: size, height }}
    >
      <Svg width={size} height={height} viewBox="0 0 84 104">
        {/* Stem */}
        <Path
          d="M42 62 V32"
          stroke={stemColor}
          strokeWidth={5}
          strokeLinecap="round"
        />

        {/* Left & Right Animated Leaves */}
        <AnimatedG animatedProps={leftLeafProps}>
          <Path
            fill={leftLeafColor}
            d="M42 50 C14 54 6 36 9 28 C28 25 42 34 42 50 Z"
          />
        </AnimatedG>
        <AnimatedG animatedProps={rightLeafProps}>
          <Path
            fill={rightLeafColor}
            d="M42 50 C70 54 78 36 75 28 C56 25 42 34 42 50 Z"
          />
        </AnimatedG>

        {/* Falling Water Droplet */}
        <AnimatedG animatedProps={dropletProps}>
          <Path
            fill={colors.water}
            d="M42 6 C42 6 36 14 36 18 A6 6 0 0 0 48 18 C48 14 42 6 42 6 Z"
          />
        </AnimatedG>

        {/* Soil */}
        <Ellipse cx={42} cy={61} rx={24} ry={4.5} fill={colors.soil} />

        {/* Pot Body & Rim */}
        <Path fill={colors.pot} d="M16 61 H68 L60 100 H24 Z" />
        <Rect x={13} y={58} width={58} height={7} rx={3.5} fill={colors.potRim} />

        {/* Face: Eyes & Mouth */}
        <Circle cx={34} cy={77} r={3} fill="#17261C" />
        <Circle cx={50} cy={77} r={3} fill="#17261C" />
        {isThirsty ? (
          <>
            <Path
              d="M30 72 L37 74"
              stroke="#17261C"
              strokeWidth={1.8}
              strokeLinecap="round"
            />
            <Path
              d="M54 72 L47 74"
              stroke="#17261C"
              strokeWidth={1.8}
              strokeLinecap="round"
            />
            <Path
              fill="none"
              stroke="#17261C"
              strokeWidth={2.5}
              strokeLinecap="round"
              d="M35 89 Q42 82 49 89"
            />
          </>
        ) : (
          <Path
            fill="none"
            stroke="#17261C"
            strokeWidth={2.5}
            strokeLinecap="round"
            d="M35 84 Q42 91 49 84"
          />
        )}
      </Svg>
    </View>
  );
}
