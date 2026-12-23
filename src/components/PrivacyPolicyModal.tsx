import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';

interface PrivacyPolicyModalProps {
  visible: boolean;
  onClose: () => void;
}

const PRIVACY_SECTIONS: { title: string; body: string }[] = [
  {
    title: '1. Toplanan Veriler',
    body: 'BotanIQ yalnızca hesap girişi için e-posta adresinizi, bitki takip kayıtlarınızı (bitki adı, sulama aralığı, sulama geçmişi) ve isteğe bağlı olarak bağladığınız sensör ölçümlerini saklar.',
  },
  {
    title: '2. Yaprak Analizi Fotoğrafları',
    body: 'Yaprak analizi özelliği kullanıldığında fotoğraf cihazda küçültülür, geçici analiz kuyruğuna gönderilir ve okunduktan hemen sonra ham istek silinir. Analiz sonuçları bilgilendirme amaçlıdır, kesin teşhis değildir.',
  },
  {
    title: '3. Bildirimler',
    body: 'Sulama hatırlatmaları ve günlük bitki bilgileri cihazınızda yerel bildirim olarak planlanır. İsteğe bağlı sensör uyarıları için Expo Push Token yalnızca kendi kullanıcı kaydınızda tutulur.',
  },
  {
    title: '4. Veri Paylaşımı ve Güvenlik',
    body: 'Verileriniz Firebase Realtime Database üzerinde kullanıcı kimliğinize (UID) özel güvenlik kurallarıyla korunur. Üçüncü taraf reklam veya takip servisleriyle paylaşılmaz.',
  },
  {
    title: '5. Hesap ve Veri Silme',
    body: 'Ayarlar ekranındaki "Hesabı ve verileri sil" seçeneği ile hesabınızı, bitki kayıtlarınızı ve sensör verilerinizi istediğiniz zaman kalıcı olarak silebilirsiniz.',
  },
];

export function PrivacyPolicyModal({
  visible,
  onClose,
}: PrivacyPolicyModalProps) {
  const colors = useThemeColors();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <View style={styles.header}>
          <Pressable
            onPress={onClose}
            style={[styles.iconBtn, { backgroundColor: colors.card }]}
            accessibilityRole="button"
            accessibilityLabel="Gizlilik metnini kapat"
          >
            <Ionicons name="close" size={22} color={colors.ink} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.ink }]}>
            Gizlilik Metni
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text style={[styles.lead, { color: colors.muted }]}>
              BotanIQ gizliliğinize saygı duyar. Uygulama otomatik sulama
              yapmaz; yalnızca bitki bakımını hatırlatır ve öğretir.
            </Text>
            {PRIVACY_SECTIONS.map((section) => (
              <View key={section.title} style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                  {section.title}
                </Text>
                <Text style={[styles.sectionBody, { color: colors.muted }]}>
                  {section.body}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
  },
  headerSpacer: { width: 44 },
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  card: { borderRadius: 24, padding: 18, gap: 14 },
  lead: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20 },
  section: { gap: 4 },
  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: 15 },
  sectionBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
});
