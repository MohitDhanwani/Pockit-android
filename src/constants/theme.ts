import { MD3LightTheme } from 'react-native-paper';

export const APP_COLORS = {
  primary: '#0F766E',
  primaryContainer: '#CCFBF1',
  secondary: '#1E293B',
  secondaryContainer: '#E2E8F0',
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceVariant: '#F1F5F9',
  text: '#0F172A',
  textMuted: '#64748B',
  border: '#E2E8F0',
  success: '#16A34A',
  successContainer: '#DCFCE7',
  warning: '#D97706',
  warningContainer: '#FEF3C7',
  danger: '#DC2626',
  dangerContainer: '#FEE2E2',
};

export const appTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: APP_COLORS.primary,
    primaryContainer: APP_COLORS.primaryContainer,
    secondary: APP_COLORS.secondary,
    secondaryContainer: APP_COLORS.secondaryContainer,
    background: APP_COLORS.background,
    surface: APP_COLORS.surface,
    surfaceVariant: APP_COLORS.surfaceVariant,
    error: APP_COLORS.danger,
    onSurface: APP_COLORS.text,
    onSurfaceVariant: APP_COLORS.textMuted,
    outline: APP_COLORS.border,
  },
};
