export const colors = {
  // Backgrounds — layered depth
  bg: '#0A0A0F',
  bgElevated: '#111118',
  bgSheet: '#16161F',

  // Surfaces — glass cards
  surface: 'rgba(255,255,255,0.06)',
  surfaceAlt: 'rgba(255,255,255,0.10)',
  surfacePressed: 'rgba(255,255,255,0.14)',

  // Borders — subtle hairlines
  border: 'rgba(255,255,255,0.09)',
  borderStrong: 'rgba(255,255,255,0.18)',

  // Text
  text: '#F5F5F7',
  textMuted: '#8E8E99',
  textDim: '#48484F',

  // Brand / Action
  danger: '#E11D48',
  dangerDeep: '#9F0E2D',
  dangerSurface: 'rgba(225,29,72,0.12)',

  // States
  success: '#30D158',
  successSurface: 'rgba(48,209,88,0.12)',
  warning: '#FF9F0A',
  warningSurface: 'rgba(255,159,10,0.12)',

  // Misc
  accent: '#E11D48',
  scrim: 'rgba(0,0,0,0.72)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 36,
  xxxl: 48,
} as const;

export const radius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const shadow = {
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.32,
    shadowRadius: 16,
    elevation: 8,
  },
  button: {
    shadowColor: '#E11D48',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.40,
    shadowRadius: 24,
    elevation: 12,
  },
} as const;

export const typography = {
  display: { fontSize: 34, fontWeight: '700' as const, letterSpacing: -0.8, lineHeight: 40 },
  title: { fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.4 },
  subtitle: { fontSize: 17, fontWeight: '600' as const, letterSpacing: -0.2 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 22 },
  caption: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18 },
  label: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.5 },
  mono: { fontSize: 13, fontFamily: 'Menlo' as const },
} as const;

export const LEGAL_NOTICE =
  'Em risco imediato, ligue 190 ou 180. Este app é um recurso complementar.';
