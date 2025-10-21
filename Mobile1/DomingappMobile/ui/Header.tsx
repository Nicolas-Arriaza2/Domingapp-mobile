import React from 'react';
import { Text, View } from 'react-native';
import { colors, spacing } from './theme';

export default function Header({ left, title, right }: {
  left?: React.ReactNode; title: string; right?: React.ReactNode;
}) {
  return (
    <View style={{ backgroundColor: colors.surface, paddingHorizontal: spacing(4), paddingTop: spacing(2), paddingBottom: spacing(2) }}>
      <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ minWidth: 44 }}>{left}</View>
        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.brand }}>{title}</Text>
        <View style={{ minWidth: 44, alignItems: 'flex-end' }}>{right}</View>
      </View>
    </View>
  );
}
