import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Txt from './Txt';
import { colors } from '../theme';

/** Contrôle de quantité − / + (panier, livraison, transferts de stock). */
export function QtyStepper({ value, onChange, min = 0, max = 99, size = 'md', disabled = false, style }) {
  const dim = size === 'sm' ? 28 : 34;
  const icon = size === 'sm' ? 15 : 17;
  const canMinus = !disabled && value > min;
  const canPlus = !disabled && value < max;

  const btn = (enabled) => [
    styles.btn,
    { width: dim, height: dim, borderRadius: dim / 2 },
    !enabled && { opacity: 0.32 },
  ];

  return (
    <View style={[styles.wrap, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Diminuer la quantité"
        disabled={!canMinus}
        onPress={() => onChange?.(value - 1)}
        hitSlop={4}
        style={({ pressed }) => [btn(canMinus), pressed && { backgroundColor: colors.goldPale }]}
      >
        <Ionicons name="remove" size={icon} color={colors.burgundy} />
      </Pressable>
      <Txt
        style={{
          minWidth: size === 'sm' ? 24 : 30,
          textAlign: 'center',
          fontFamily: 'DMSans_700Bold',
          fontSize: size === 'sm' ? 13.5 : 15,
          color: colors.ink,
        }}
      >
        {value}
      </Txt>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Augmenter la quantité"
        disabled={!canPlus}
        onPress={() => onChange?.(value + 1)}
        hitSlop={4}
        style={({ pressed }) => [btn(canPlus), styles.plus, pressed && { backgroundColor: colors.burgundyDark }]}
      >
        <Ionicons name="add" size={icon} color={colors.cream} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.creamDark,
  },
  plus: { backgroundColor: colors.burgundy },
});

export default QtyStepper;
