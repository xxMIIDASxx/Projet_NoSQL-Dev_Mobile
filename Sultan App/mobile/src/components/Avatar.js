import React from 'react';
import { StyleSheet, View } from 'react-native';
import Txt from './Txt';
import { colors } from '../theme';
import { initials } from '../lib/format';

/** Avatar à initiales (sans photo : cohérent avec l'identité de marque). */
export function Avatar({ name, size = 42, tone = 'burgundy', style }) {
  const palettes = {
    burgundy: { bg: colors.burgundy, fg: colors.goldPale, border: colors.gold },
    gold: { bg: colors.goldPale, fg: colors.burgundy, border: '#E8D29A' },
    cream: { bg: colors.creamDark, fg: colors.burgundy, border: colors.line },
    dark: { bg: 'rgba(255,255,255,0.14)', fg: colors.cream, border: 'rgba(255,255,255,0.25)' },
  };
  const p = palettes[tone] || palettes.burgundy;
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: p.bg,
          borderColor: p.border,
        },
        style,
      ]}
    >
      <Txt
        style={{
          fontFamily: 'PlayfairDisplay_700Bold',
          fontSize: Math.round(size * 0.36),
          color: p.fg,
          letterSpacing: 0.3,
        }}
      >
        {initials(name)}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
  },
});

export default Avatar;
