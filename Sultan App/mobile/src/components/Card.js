import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Txt from './Txt';
import { colors, radius, shadow } from '../theme';

/** Carte de surface (papier chaud, bordure fine, ombre douce). */
export function Card({ children, style, onPress, padded = true, tone = 'paper', ...rest }) {
  const tones = {
    paper: { backgroundColor: colors.paper, borderColor: colors.line },
    cream: { backgroundColor: colors.cream, borderColor: colors.line },
    gold: { backgroundColor: colors.goldPale, borderColor: '#E8D29A' },
    burgundy: { backgroundColor: colors.burgundyDeep, borderColor: colors.burgundy },
    transparent: { backgroundColor: 'transparent', borderColor: 'transparent' },
  };
  const palette = tones[tone] || tones.paper;
  const base = [styles.card, palette, padded && styles.padded, style];

  if (!onPress) return <View style={base} {...rest}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [base, pressed && { opacity: 0.9, transform: [{ scale: 0.995 }] }]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}

export function Divider({ style, label }) {
  if (label) {
    return (
      <View style={[styles.dividerRow, style]}>
        <View style={styles.dividerLine} />
        <Txt variant="caption" color={colors.muted}>
          {label}
        </Txt>
        <View style={styles.dividerLine} />
      </View>
    );
  }
  return <View style={[styles.divider, style]} />;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    ...shadow.soft,
  },
  padded: { padding: 16 },
  divider: { height: 1, backgroundColor: colors.lineSoft, marginVertical: 12 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 14 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.line },
});

export default Card;
