import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Txt from './Txt';
import { colors } from '../theme';

export const BADGE_TONES = {
  neutral: { bg: colors.creamDark, fg: colors.inkSoft, border: colors.line },
  muted: { bg: '#F1ECE6', fg: colors.muted, border: '#E7E0D8' },
  success: { bg: colors.successBg, fg: colors.success, border: '#BFE3CF' },
  warn: { bg: colors.warnBg, fg: colors.warn, border: '#F1D9A8' },
  danger: { bg: colors.dangerBg, fg: colors.danger, border: '#F2C4BF' },
  info: { bg: colors.infoBg, fg: colors.info, border: '#C4DCEC' },
  gold: { bg: colors.goldPale, fg: colors.goldDeep, border: '#E8D29A' },
  burgundy: { bg: '#F7E3E5', fg: colors.burgundy, border: '#EBC3C7' },
  purple: { bg: colors.purpleBg, fg: colors.purple, border: '#DACFEE' },
  dark: { bg: 'rgba(255,255,255,0.12)', fg: colors.cream, border: 'rgba(255,255,255,0.18)' },
};

/** Pastille de statut / rôle / mode de paiement. */
export function Badge({ label, tone = 'neutral', icon, size = 'md', style, bg, color, border, dot = false }) {
  const t = BADGE_TONES[tone] || BADGE_TONES.neutral;
  const background = bg || t.bg;
  const fg = color || t.fg;
  const small = size === 'sm';
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: background,
          borderColor: border || t.border,
          paddingVertical: small ? 3 : 5,
          paddingHorizontal: small ? 8 : 10,
        },
        style,
      ]}
    >
      {dot ? <View style={[styles.dot, { backgroundColor: fg }]} /> : null}
      {icon ? <Ionicons name={icon} size={small ? 11 : 13} color={fg} /> : null}
      <Txt
        numberOfLines={1}
        style={{
          fontFamily: 'DMSans_600SemiBold',
          fontSize: small ? 10.5 : 11.5,
          lineHeight: small ? 14 : 16,
          color: fg,
          letterSpacing: 0.2,
        }}
      >
        {label}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
});

export default Badge;
