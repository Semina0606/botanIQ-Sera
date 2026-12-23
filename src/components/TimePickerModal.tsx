import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';
import { AppButton } from './AppButton';

interface TimePickerModalProps {
  visible: boolean;
  title: string;
  initialHour: number;
  initialMinute: number;
  onClose: () => void;
  onConfirm: (hour: number, minute: number) => void;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function TimePickerModal({
  visible,
  title,
  initialHour,
  initialMinute,
  onClose,
  onConfirm,
}: TimePickerModalProps) {
  const colors = useThemeColors();
  const [hour, setHour] = useState(initialHour);
  const [minute, setMinute] = useState(initialMinute);

  const stepHour = (delta: number) => {
    setHour((prev) => (prev + delta + 24) % 24);
  };

  const stepMinute = (delta: number) => {
    setMinute((prev) => (prev + delta + 60) % 60);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.card }]}>
          <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>

          <View style={styles.pickerRow}>
            <View style={styles.column}>
              <Pressable
                onPress={() => stepHour(1)}
                accessibilityRole="button"
                accessibilityLabel="Saati artır"
                style={[styles.stepBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="chevron-up" size={22} color={colors.ink} />
              </Pressable>
              <Text style={[styles.valueText, { color: colors.ink }]}>
                {pad2(hour)}
              </Text>
              <Pressable
                onPress={() => stepHour(-1)}
                accessibilityRole="button"
                accessibilityLabel="Saati azalt"
                style={[styles.stepBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="chevron-down" size={22} color={colors.ink} />
              </Pressable>
              <Text style={[styles.unitLabel, { color: colors.muted }]}>Saat</Text>
            </View>

            <Text style={[styles.colon, { color: colors.ink }]}>:</Text>

            <View style={styles.column}>
              <Pressable
                onPress={() => stepMinute(5)}
                accessibilityRole="button"
                accessibilityLabel="Dakikayı artır"
                style={[styles.stepBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="chevron-up" size={22} color={colors.ink} />
              </Pressable>
              <Text style={[styles.valueText, { color: colors.ink }]}>
                {pad2(minute)}
              </Text>
              <Pressable
                onPress={() => stepMinute(-5)}
                accessibilityRole="button"
                accessibilityLabel="Dakikayı azalt"
                style={[styles.stepBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="chevron-down" size={22} color={colors.ink} />
              </Pressable>
              <Text style={[styles.unitLabel, { color: colors.muted }]}>Dakika</Text>
            </View>
          </View>

          <View style={styles.footer}>
            <AppButton
              label="Vazgeç"
              variant="ghost"
              onPress={onClose}
              style={styles.footerBtn}
            />
            <AppButton
              label="Kaydet"
              onPress={() => {
                onConfirm(hour, minute);
                onClose();
              }}
              style={styles.footerBtn}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  sheet: {
    borderRadius: 24,
    padding: 22,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 18,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 22,
  },
  column: {
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    width: 52,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueText: {
    fontFamily: fonts.heading,
    fontSize: 32,
    minWidth: 52,
    textAlign: 'center',
  },
  unitLabel: {
    fontFamily: fonts.body,
    fontSize: 12,
  },
  colon: {
    fontFamily: fonts.heading,
    fontSize: 28,
    marginBottom: 22,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
  },
  footerBtn: {
    flex: 1,
  },
});
