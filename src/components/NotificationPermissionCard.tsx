import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { AppButton } from './AppButton';

interface NotificationPermissionCardProps {
  onAllow: () => void;
  onDismiss: () => void;
}

export function NotificationPermissionCard({
  onAllow,
  onDismiss,
}: NotificationPermissionCardProps) {
  const colors = useThemeColors();

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.header}>
        <View style={[styles.iconBadge, { backgroundColor: colors.waterSurface }]}>
          <Ionicons name="notifications-outline" size={22} color={colors.water} />
        </View>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.ink }]}>
            Sulama zamanını hatırlatalım mı?
          </Text>
          <Text style={[styles.body, { color: colors.muted }]}>
            Bitkilerinin kontrol günü geldiğinde sana haber verelim, her gün de
            kısa bir bitki bakımı bilgisi paylaşalım.
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <AppButton
          label="Bildirimlere izin ver"
          onPress={onAllow}
          style={styles.allowBtn}
        />
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.dismissBtn,
            { opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <Text style={[styles.dismissText, { color: colors.muted }]}>
            Şimdi değil
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 16,
    marginBottom: 4,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  allowBtn: {
    flex: 1,
  },
  dismissBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dismissText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
});
