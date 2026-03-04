/**
 * LivrAI Design System
 * Premium dark theme with violet accent gradient
 */

export const Colors = {
  // Background
  bg: '#0A0A1A',
  bgCard: '#12122A',
  bgElevated: '#1A1A38',

  // Accent gradient: violet → indigo
  accent: '#7C3AED',
  accentLight: '#A78BFA',
  accentDark: '#5B21B6',

  // Status colors
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6',

  // Text
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#475569',

  // Borders
  border: 'rgba(124, 58, 237, 0.2)',
  borderLight: 'rgba(255, 255, 255, 0.08)',

  // Status pill colors
  statusPending: '#F59E0B',
  statusAssigned: '#3B82F6',
  statusDelivered: '#10B981',
  statusFailed: '#EF4444',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};

export const Typography = {
  h1: { fontSize: 28, fontWeight: '700' as const, color: Colors.text },
  h2: { fontSize: 22, fontWeight: '700' as const, color: Colors.text },
  h3: { fontSize: 18, fontWeight: '600' as const, color: Colors.text },
  body: { fontSize: 15, fontWeight: '400' as const, color: Colors.text },
  bodySmall: { fontSize: 13, fontWeight: '400' as const, color: Colors.textSecondary },
  caption: { fontSize: 11, fontWeight: '500' as const, color: Colors.textMuted },
  label: { fontSize: 12, fontWeight: '600' as const, color: Colors.textSecondary, letterSpacing: 0.8 },
};
