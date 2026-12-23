import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton } from '../../components/AppButton';
import { AppInput } from '../../components/AppInput';
import { OfflineBanner } from '../../components/ScreenState';
import { useAuthStore } from '../../stores/useAuthStore';
import { useNetworkStore } from '../../stores/useNetworkStore';
import { useThemeColors } from '../../theme/colors';
import { fonts } from '../../theme/typography';
import { authCredentialsSchema, emailOnlySchema } from '../../types/plant';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthScreen() {
  const colors = useThemeColors();
  const isOffline = useNetworkStore((s) => s.isOffline);
  const {
    isBusy,
    isConfigured,
    errorMessage,
    infoMessage,
    clearMessages,
    signIn,
    signUp,
    resetPassword,
  } = useAuthStore();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setEmailError(null);
    setPasswordError(null);
    clearMessages();
  };

  const handleSubmit = async () => {
    setEmailError(null);
    setPasswordError(null);
    clearMessages();

    if (mode === 'reset') {
      const parsed = emailOnlySchema.safeParse({ email });
      if (!parsed.success) {
        setEmailError(parsed.error.issues[0]?.message ?? 'Geçerli bir e-posta yaz.');
        return;
      }
      await resetPassword(parsed.data.email);
      return;
    }

    const parsed = authCredentialsSchema.safeParse({ email, password });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'email') setEmailError(issue.message);
        if (issue.path[0] === 'password') setPasswordError(issue.message);
      }
      return;
    }

    if (mode === 'login') {
      await signIn(parsed.data.email, parsed.data.password);
    } else {
      await signUp(parsed.data.email, parsed.data.password);
    }
  };

  const heading =
    mode === 'login'
      ? 'Tekrar hoş geldin'
      : mode === 'register'
        ? 'Yeni hesap oluştur'
        : 'Şifreni sıfırla';

  const subtitle =
    mode === 'login'
      ? 'Bitkilerinin bakım hatırlatmalarına devam etmek için giriş yap.'
      : mode === 'register'
        ? 'Ücretsiz hesabını oluştur; ne zaman sulayacağını biz hatırlatalım.'
        : 'E-posta adresini yaz, sana sıfırlama bağlantısı gönderelim.';

  const submitLabel =
    mode === 'login'
      ? 'Giriş yap'
      : mode === 'register'
        ? 'Kayıt ol'
        : 'Sıfırlama bağlantısı gönder';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandRow}>
            <View style={[styles.logoBadge, { backgroundColor: colors.leaf }]}>
              <Ionicons name="leaf" size={24} color={colors.onLeaf} />
            </View>
            <View>
              <Text style={[styles.brandName, { color: colors.ink }]}>BotanIQ</Text>
              <Text style={[styles.brandTag, { color: colors.muted }]}>
                Bitki bakım arkadaşın
              </Text>
            </View>
          </View>

          <OfflineBanner isOffline={isOffline} />

          {!isConfigured ? (
            <View
              style={[styles.notice, { backgroundColor: colors.warningBg }]}
              accessibilityRole="alert"
            >
              <Ionicons name="settings-outline" size={20} color={colors.warningInk} />
              <Text style={[styles.noticeText, { color: colors.warningInk }]}>
                Firebase ayarları henüz eklenmemiş. Proje kökündeki `.env.example`
                dosyasını `.env` olarak kopyalayıp değerleri doldur.
              </Text>
            </View>
          ) : null}

          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text style={[styles.title, { color: colors.ink }]}>{heading}</Text>
            <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text>

            <AppInput
              label="E-posta"
              value={email}
              onChangeText={setEmail}
              placeholder="ornek@eposta.com"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              error={emailError}
            />

            {mode !== 'reset' ? (
              <AppInput
                label="Şifre"
                value={password}
                onChangeText={setPassword}
                placeholder="En az 6 karakter"
                secureTextEntry
                autoCapitalize="none"
                textContentType={mode === 'login' ? 'password' : 'newPassword'}
                error={passwordError}
              />
            ) : null}

            {errorMessage ? (
              <View
                style={[styles.feedbackBox, { backgroundColor: colors.dangerBg }]}
                accessibilityRole="alert"
              >
                <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
                <Text style={[styles.feedbackText, { color: colors.danger }]}>
                  {errorMessage}
                </Text>
              </View>
            ) : null}

            {infoMessage ? (
              <View
                style={[styles.feedbackBox, { backgroundColor: colors.waterSurface }]}
                accessibilityRole="status"
              >
                <Ionicons name="checkmark-circle-outline" size={18} color={colors.ink} />
                <Text style={[styles.feedbackText, { color: colors.ink }]}>
                  {infoMessage}
                </Text>
              </View>
            ) : null}

            <AppButton
              label={submitLabel}
              onPress={handleSubmit}
              loading={isBusy}
              disabled={!isConfigured || isOffline}
              style={styles.submitBtn}
            />

            {mode === 'login' ? (
              <View style={styles.linksRow}>
                <Pressable
                  onPress={() => switchMode('reset')}
                  style={styles.linkBtn}
                  accessibilityRole="button"
                >
                  <Text style={[styles.linkText, { color: colors.leaf }]}>
                    Şifremi unuttum
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => switchMode('register')}
                  style={styles.linkBtn}
                  accessibilityRole="button"
                >
                  <Text style={[styles.linkText, { color: colors.leaf }]}>
                    Hesap oluştur
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={() => switchMode('login')}
                style={[styles.linkBtn, styles.centerLink]}
                accessibilityRole="button"
              >
                <Text style={[styles.linkText, { color: colors.leaf }]}>
                  Giriş ekranına dön
                </Text>
              </Pressable>
            )}
          </View>

          <Text style={[styles.footnote, { color: colors.muted }]}>
            BotanIQ otomatik sulama yapmaz. Yalnızca hatırlatır; sulamadan önce
            toprağı kontrol etmen yeterli.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  logoBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontFamily: fonts.headingBold,
    fontSize: 26,
  },
  brandTag: {
    fontFamily: fonts.body,
    fontSize: 14,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    borderRadius: 16,
    marginBottom: 14,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  card: {
    borderRadius: 24,
    padding: 20,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 22,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 18,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    marginBottom: 12,
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  submitBtn: {
    marginTop: 4,
  },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  linkBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  centerLink: {
    alignSelf: 'center',
    marginTop: 8,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '700',
  },
  footnote: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 18,
    paddingHorizontal: 8,
  },
});
