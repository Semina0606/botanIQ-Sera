import { useColorScheme } from 'react-native';
import { useThemeStore } from '../stores/useThemeStore';

export interface ThemeColors {
  isDark: boolean;
  bg: string;
  card: string;
  ink: string;
  muted: string;
  leaf: string;
  onLeaf: string;
  water: string;
  waterSurface: string;
  sun: string;
  soil: string;
  pot: string;
  potRim: string;
  border: string;
  skeleton: string;
  danger: string;
  dangerBg: string;
  warningBg: string;
  warningInk: string;
}

export const lightColors: ThemeColors = {
  isDark: false,
  bg: '#F6F1E4',
  card: '#FFFDF7',
  ink: '#17261C',
  muted: '#5D6B5F',
  leaf: '#1F6B45',
  onLeaf: '#FFFFFF',
  water: '#2F9BD6',
  waterSurface: '#D5EDF8',
  sun: '#F2B33D',
  soil: '#6B4A32',
  pot: '#C9684A',
  potRim: '#B5573B',
  border: '#D8D1BF',
  skeleton: '#E8E1CF',
  danger: '#B42318',
  dangerBg: '#FEE4E2',
  warningBg: '#FEF0C7',
  warningInk: '#7A2E0E',
};

export const darkColors: ThemeColors = {
  isDark: true,
  bg: '#0C1712',
  card: '#14251D',
  ink: '#EEF5E6',
  muted: '#9DB3A3',
  leaf: '#B9E66C',
  onLeaf: '#0C1712',
  water: '#2F9BD6',
  waterSurface: '#17364A',
  sun: '#F2B33D',
  soil: '#6B4A32',
  pot: '#C9684A',
  potRim: '#B5573B',
  border: '#253D31',
  skeleton: '#1E352A',
  danger: '#F97066',
  dangerBg: '#3A1816',
  warningBg: '#3A280A',
  warningInk: '#FEC84B',
};

export function useThemeColors(): ThemeColors {
  const systemScheme = useColorScheme();
  const mode = useThemeStore((s) => s.mode);
  const resolved = mode === 'system' ? systemScheme : mode;
  return resolved === 'dark' ? darkColors : lightColors;
}
