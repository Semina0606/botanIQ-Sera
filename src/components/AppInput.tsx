import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useThemeColors } from '../theme/colors';
import { fonts } from '../theme/typography';

interface AppInputProps extends TextInputProps {
  label: string;
  error?: string | null;
}

export function AppInput({ label, error, style, ...rest }: AppInputProps) {
  const colors = useThemeColors();

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: colors.ink }]}>{label}</Text>
      <TextInput
        {...rest}
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        style={[
          styles.input,
          {
            backgroundColor: colors.card,
            color: colors.ink,
            borderColor: error ? colors.danger : colors.border,
          },
          style,
        ]}
      />
      {error ? (
        <Text style={[styles.error, { color: colors.danger }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: fonts.body,
    fontSize: 15,
  },
  error: {
    marginTop: 5,
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
  },
});
