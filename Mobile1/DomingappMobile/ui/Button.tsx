import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, ViewStyle } from 'react-native';
import { colors, radii, shadow, spacing } from './theme';

type Props = {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: 'brand' | 'neutral' | 'danger' | 'ghost';
  style?: ViewStyle;
  small?: boolean;
  pill?: boolean;
};

export default function Button({
  children, onPress, disabled, loading, tone = 'brand', style, small, pill
}: Props) {
  const bg =
    tone === 'brand'  ? colors.brand :
    tone === 'danger' ? colors.danger :
    tone === 'neutral'? colors.text :
    'transparent';

  const textColor = tone === 'ghost' ? colors.text : '#fff';
  const borderColor = tone === 'ghost' ? colors.border : 'transparent';

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[{
        backgroundColor: bg,
        paddingHorizontal: spacing(small ? 3 : 4),
        paddingVertical: spacing(small ? 2 : 3),
        borderRadius: pill ? radii.pill : radii.md,
        borderWidth: 1,
        borderColor,
        opacity: disabled ? 0.7 : 1,
        ...(tone !== 'ghost' ? shadow.card : {}),
      }, style]}
    >
      {loading ? <ActivityIndicator color={textColor} /> :
        <Text style={{ color: textColor, fontWeight: '800' }}>{children}</Text>}
    </TouchableOpacity>
  );
}
