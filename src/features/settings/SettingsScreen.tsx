import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton } from '../../components/AppButton';
import { OfflineBanner } from '../../components/ScreenState';
import { PrivacyPolicyModal } from '../../components/PrivacyPolicyModal';
import { TimePickerModal } from '../../components/TimePickerModal';
import { sendTestNotification } from '../../services/notificationService';
import { useAuthStore } from '../../stores/useAuthStore';
import { useNetworkStore } from '../../stores/useNetworkStore';
import { useNotificationStore } from '../../stores/useNotificationStore';
import { type ThemeMode, useThemeStore } from '../../stores/useThemeStore';
import { useThemeColors } from '../../theme/colors';
import { fonts } from '../../theme/typography';

const THEME_OPTIONS: { mode: ThemeMode; label: string }[] = [
  { mode: 'system', label: 'Sistem' },
  { mode: 'light', label: 'Gündüz' },
  { mode: 'dark', label: 'Gece' },
];

function formatClock(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function SettingsScreen() {
  const colors = useThemeColors();
  const isOffline = useNetworkStore((s) => s.isOffline);
  const { mode, setMode } = useThemeStore();
  const { user, isBusy, errorMessage, clearMessages, signOut, deleteAccount } =
    useAuthStore();
  const {
    permissionStatus,
    wateringEnabled,
    wateringHour,
    wateringMinute,
    dailyFactEnabled,
    dailyFactHour,
    dailyFactMinute,
    requestPermission,
    setWateringEnabled,
    setWateringTime,
    setDailyFactEnabled,
    setDailyFactTime,
  } = useNotificationStore();

  const [editingTimeTarget, setEditingTimeTarget] = useState<
    'watering' | 'dailyFact' | null
  >(null);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);

  const handleSendTest = async () => {
    setIsSendingTest(true);
    const sent = await sendTestNotification();
    setIsSendingTest(false);
    if (sent) {
      Alert.alert(
        'Test bildirimi planlandı',
        'Bildirim 3 saniye içinde gelecek. İstersen şimdi uygulamayı arka plana alabilirsin.'
      );
    } else {
      Alert.alert(
        'Bildirim izni gerekli',
        'Test bildirimi göndermek için cihaz ayarlarından bildirim izni vermen gerekiyor.',
        [
          { text: 'Tamam', style: 'cancel' },
          {
            text: 'Ayarları aç',
            onPress: () => {
              void Linking.openSettings();
            },
          },
        ]
      );
    }
  };

  const handleSignOut = () => {
    clearMessages();
    Alert.alert('Çıkış yapılsın mı?', 'İstediğin zaman tekrar giriş yapabilirsin.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Çıkış yap',
        onPress: () => {
          void signOut();
        },
      },
    ]);
  };

  const handleDeleteAccount = () => {
    clearMessages();
    Alert.alert(
      'Hesabı ve verileri sil',
      'Bu işlem geri alınamaz. Hesabın, kayıtlı bitkilerin ve sensör sonuçların kalıcı olarak silinir.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Kalıcı olarak sil',
          style: 'destructive',
          onPress: () => {
            void deleteAccount();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.heading, { color: colors.ink }]}>Ayarlar</Text>
        <OfflineBanner isOffline={isOffline} />

        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <View style={styles.row}>
            <Ionicons name="person-circle-outline" size={28} color={colors.leaf} />
            <View style={styles.flex}>
              <Text style={[styles.cardLabel, { color: colors.muted }]}>
                Aktif hesap
              </Text>
              <Text style={[styles.email, { color: colors.ink }]} numberOfLines={1}>
                {user?.email ?? 'Bilinmiyor'}
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>Görünüm</Text>
          <View style={styles.themeRow}>
            {THEME_OPTIONS.map((option) => {
              const selected = mode === option.mode;
              return (
                <Pressable
                  key={option.mode}
                  onPress={() => setMode(option.mode)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[
                    styles.themeChip,
                    {
                      backgroundColor: selected ? colors.leaf : 'transparent',
                      borderColor: selected ? colors.leaf : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.themeChipText,
                      { color: selected ? colors.onLeaf : colors.ink },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {errorMessage ? (
          <View
            style={[styles.errorBox, { backgroundColor: colors.dangerBg }]}
            accessibilityRole="alert"
          >
            <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
            <Text style={[styles.errorText, { color: colors.danger }]}>
              {errorMessage}
            </Text>
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>
            Bildirimler
          </Text>

          {permissionStatus === 'denied' ? (
            <View
              style={[
                styles.permissionBanner,
                { backgroundColor: colors.warningBg },
              ]}
            >
              <Text style={[styles.permissionText, { color: colors.warningInk }]}>
                Bildirim izni kapalı. Hatırlatmalar için sistem ayarlarından izin
                verebilirsin.
              </Text>
              <AppButton
                label="Ayarları aç"
                variant="ghost"
                onPress={() => {
                  void Linking.openSettings();
                }}
                style={styles.permissionBtn}
              />
            </View>
          ) : permissionStatus === 'undetermined' ? (
            <AppButton
              label="Bildirim izni ver"
              onPress={() => {
                void requestPermission();
              }}
              style={styles.btn}
            />
          ) : null}

          <View style={styles.notifRow}>
            <View style={styles.flex}>
              <Text style={[styles.notifTitle, { color: colors.ink }]}>
                Sulama hatırlatmaları
              </Text>
              <Text style={[styles.notifSub, { color: colors.muted }]}>
                Kontrol günü geldiğinde haber ver
              </Text>
            </View>
            <Pressable
              onPress={() => setEditingTimeTarget('watering')}
              disabled={!wateringEnabled}
              accessibilityRole="button"
              accessibilityLabel="Sulama hatırlatma saatini seç"
              style={[
                styles.timeChip,
                {
                  borderColor: colors.border,
                  opacity: wateringEnabled ? 1 : 0.45,
                },
              ]}
            >
              <Text style={[styles.timeChipText, { color: colors.ink }]}>
                {formatClock(wateringHour, wateringMinute)}
              </Text>
            </Pressable>
            <Switch
              value={wateringEnabled}
              onValueChange={setWateringEnabled}
              trackColor={{ false: colors.border, true: colors.leaf }}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <View style={styles.notifRow}>
            <View style={styles.flex}>
              <Text style={[styles.notifTitle, { color: colors.ink }]}>
                Günlük bitki bilgisi
              </Text>
              <Text style={[styles.notifSub, { color: colors.muted }]}>
                Her gün kısa bir bakım ipucu
              </Text>
            </View>
            <Pressable
              onPress={() => setEditingTimeTarget('dailyFact')}
              disabled={!dailyFactEnabled}
              accessibilityRole="button"
              accessibilityLabel="Günlük bilgi saatini seç"
              style={[
                styles.timeChip,
                {
                  borderColor: colors.border,
                  opacity: dailyFactEnabled ? 1 : 0.45,
                },
              ]}
            >
              <Text style={[styles.timeChipText, { color: colors.ink }]}>
                {formatClock(dailyFactHour, dailyFactMinute)}
              </Text>
            </Pressable>
            <Switch
              value={dailyFactEnabled}
              onValueChange={setDailyFactEnabled}
              trackColor={{ false: colors.border, true: colors.leaf }}
            />
          </View>

          <AppButton
            label="Test bildirimi gönder"
            variant="ghost"
            onPress={() => {
              void handleSendTest();
            }}
            loading={isSendingTest}
            style={styles.testBtn}
          />
        </View>

        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>
            Oturum ve hesap
          </Text>
          <AppButton
            label="Çıkış yap"
            variant="ghost"
            onPress={handleSignOut}
            loading={isBusy}
            style={styles.btn}
          />
          <AppButton
            label="Hesabımı ve verilerimi sil"
            variant="danger"
            onPress={handleDeleteAccount}
            loading={isBusy}
            disabled={isOffline}
            accessibilityHint="Hesabını ve kayıtlı tüm uygulama verilerini kalıcı olarak siler."
          />
        </View>

        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>
            Hakkında ve Gizlilik
          </Text>
          <AppButton
            label="Gizlilik metnini görüntüle"
            variant="ghost"
            onPress={() => setIsPrivacyOpen(true)}
            style={styles.btn}
          />
          <Text style={[styles.note, { color: colors.muted }]}>
            BotanIQ otomatik sulama yapmaz; yalnızca hatırlatır ve bitki
            bakımını öğretir.
          </Text>
        </View>
      </ScrollView>

      <PrivacyPolicyModal
        visible={isPrivacyOpen}
        onClose={() => setIsPrivacyOpen(false)}
      />

      <TimePickerModal
        key={editingTimeTarget ?? 'closed'}
        visible={editingTimeTarget !== null}
        title={
          editingTimeTarget === 'watering'
            ? 'Sulama hatırlatma saati'
            : 'Günlük bilgi saati'
        }
        initialHour={
          editingTimeTarget === 'watering' ? wateringHour : dailyFactHour
        }
        initialMinute={
          editingTimeTarget === 'watering' ? wateringMinute : dailyFactMinute
        }
        onClose={() => setEditingTimeTarget(null)}
        onConfirm={(hour, minute) => {
          if (editingTimeTarget === 'watering') {
            setWateringTime(hour, minute);
          } else if (editingTimeTarget === 'dailyFact') {
            setDailyFactTime(hour, minute);
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1, flexShrink: 1 },
  content: { padding: 20 },
  heading: {
    fontFamily: fonts.heading,
    fontSize: 28,
    marginBottom: 14,
  },
  card: { borderRadius: 24, padding: 18, marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    marginBottom: 2,
  },
  email: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
  },
  sectionTitle: {
    fontFamily: fonts.heading,
    fontSize: 17,
    marginBottom: 12,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  themeChipText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  btn: { marginBottom: 10 },
  permissionBanner: {
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  permissionText: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
  },
  permissionBtn: {
    alignSelf: 'flex-start',
  },
  notifRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  notifTitle: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
  },
  notifSub: {
    fontFamily: fonts.body,
    fontSize: 12,
    marginTop: 2,
  },
  timeChip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 36,
    justifyContent: 'center',
  },
  timeChipText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  divider: {
    height: 1,
    marginVertical: 12,
    opacity: 0.6,
  },
  testBtn: {
    marginTop: 14,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 6,
  },
});
