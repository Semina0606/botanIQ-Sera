import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';

interface FactCardProps {
  title: string;
  body: string;
  label?: string;
  onNext?: () => void;
}

export function FactCard({
  title,
  body,
  label = 'Biliyor muydun?',
  onNext,
}: FactCardProps) {
  const colors = useThemeColors();

  return (
    <LinearGradient
      colors={[colors.waterSurface, colors.card]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.card, { borderColor: colors.border }]}
    >
      <View style={styles.headerRow}>
        <View style={styles.labelRow}>
          <View style={[styles.badge, { backgroundColor: colors.water }]}>
            <Ionicons name="water" size={14} color="#FFFFFF" />
          </View>
          <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
        </View>
        {onNext ? (
          <Pressable
            onPress={onNext}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Başka bilgi göster"
            style={({ pressed }) => [
              styles.nextBtn,
              {
                borderColor: colors.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons name="refresh" size={14} color={colors.ink} />
            <Text style={[styles.nextText, { color: colors.ink }]}>Başka bilgi</Text>
          </Pressable>
        ) : null}
      </View>

      <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
      <Text style={[styles.body, { color: colors.ink }]}>{body}</Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderTopLeftRadius: 56,
    borderTopRightRadius: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingVertical: 22,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
    flexWrap: 'wrap',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    minHeight: 32,
  },
  nextText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 19,
    lineHeight: 25,
    marginBottom: 6,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
  },
});
