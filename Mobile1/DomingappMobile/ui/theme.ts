export const colors = {
  brand:       '#2A6A1B',
  brandDark:   '#1F5014',
  brandLight:  '#E7F6DC',
  text:        '#111827',
  textMuted:   '#6B7280',
  border:      '#E5E7EB',
  surface:     '#FFFFFF',
  surfaceAlt:  '#F9FAFB',
  danger:      '#ef4444',
  success:     '#22c55e',
  shadow:      '#000',
};

export const radii = {
  xs: 6, sm: 10, md: 12, lg: 16, xl: 20, '2xl': 24, pill: 999,
};

export const shadow = {
  card: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
};

export const spacing = (n: number) => n * 4; // 4px scale
