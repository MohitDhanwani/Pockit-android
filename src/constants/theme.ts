export const APP_COLORS = {
  background: '#09090B',
  surface: '#111114',
  surfaceElevated: '#18181B',
  surfaceVariant: '#18181B',
  surfaceHover: '#27272A',
  border: '#27272A',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderGlow: 'rgba(16, 185, 129, 0.38)',

  text: '#FAFAFA',
  textSecondary: '#D4D4D8',
  textMuted: '#71717A',

  primary: '#10B981',
  primaryLight: '#34D399',
  primaryContainer: 'rgba(16, 185, 129, 0.14)',

  secondary: '#FAFAFA',
  secondaryContainer: '#27272A',
  accent: '#818CF8',
  accentContainer: 'rgba(129, 140, 248, 0.14)',

  success: '#10B981',
  successContainer: 'rgba(16, 185, 129, 0.14)',
  warning: '#F59E0B',
  warningContainer: 'rgba(245, 158, 11, 0.14)',
  danger: '#EF4444',
  dangerContainer: 'rgba(239, 68, 68, 0.14)',
} as const;

/** Spacing scale (4pt grid). */
export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;

/** Corner radii. Cards 16, controls 12, chips full. */
export const RADIUS = { sm: 8, md: 12, lg: 16, xl: 20, full: 999 } as const;

/** Typography presets — tight tracking on display sizes, tabular numerals for money. */
export const TYPE = {
  display: { fontSize: 34, fontWeight: '800', letterSpacing: -1.1, color: APP_COLORS.text },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.7, color: APP_COLORS.text },
  heading: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3, color: APP_COLORS.text },
  body: { fontSize: 15, fontWeight: '500', color: APP_COLORS.text },
  caption: { fontSize: 12, fontWeight: '500', color: APP_COLORS.textMuted },
  overline: { fontSize: 11, fontWeight: '700', letterSpacing: 0.9, color: APP_COLORS.textMuted },
} as const;
