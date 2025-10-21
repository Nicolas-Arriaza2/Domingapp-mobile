import React from 'react';
import { Text, View } from 'react-native';
import { colors, radii, spacing } from './theme';

export function Badge({ children }: { children: React.ReactNode }) {
  return (
    <View style={{
      paddingHorizontal: spacing(3),
      paddingVertical: spacing(1.5),
      backgroundColor: colors.brandLight,
      borderRadius: radii.pill,
      borderWidth: 1,
      borderColor: '#D7EFC0'
    }}>
      <Text style={{ color: colors.brand, fontWeight: '700' }}>{children}</Text>
    </View>
  );
}
