import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Txt from './Txt';
import { colors, radius } from '../theme';

const TONES = {
  burgundy: { bg: '#F7E3E5', fg: colors.burgundy },
  gold: { bg: colors.goldPale, fg: colors.goldDeep },
  info: { bg: colors.infoBg, fg: colors.info },
  success: { bg: colors.successBg, fg: colors.success },
  warn: { bg: colors.warnBg, fg: colors.warn },
  danger: { bg: colors.dangerBg, fg: colors.danger },
  purple: { bg: colors.purpleBg, fg: colors.purple },
  neutral: { bg: colors.creamDark, fg: colors.inkSoft },
};

/** Ligne de menu ou d'action avec icône, libellé, description et chevron. */
export function MenuRow({ icon, label, description, onPress, tone = 'burgundy', right, showChevron = true, style, disabled = false }) {
  const t = TONES[tone] || TONES.burgundy;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, pressed && onPress && { opacity: 0.7 }, disabled && { opacity: 0.45 }, style]}
    >
      <View style={[styles.iconWrap, { backgroundColor: t.bg }]}>
        <Ionicons name={icon} size={19} color={t.fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="semibold" color={colors.ink}>
          {label}
        </Txt>
        {description ? (
          <Txt variant="small" color={colors.muted} style={{ marginTop: 1, fontSize: 12 }}>
            {description}
          </Txt>
        ) : null}
      </View>
      {right}
      {showChevron && onPress ? <Ionicons name="chevron-forward" size={17} color={colors.muted} /> : null}
    </Pressable>
  );
}

/** Tuile d'action rapide (tableau de bord admin, accueil). */
export function ActionTile({ icon, label, sublabel, onPress, tone = 'burgundy', badge, style }) {
  const t = TONES[tone] || TONES.burgundy;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.tile, pressed && { opacity: 0.86, transform: [{ scale: 0.985 }] }, style]}
    >
      <View style={[styles.tileIcon, { backgroundColor: t.bg }]}>
        <Ionicons name={icon} size={21} color={t.fg} />
      </View>
      <Txt variant="semibold" numberOfLines={1} style={{ marginTop: 9, fontSize: 13.5 }}>
        {label}
      </Txt>
      {sublabel ? (
        <Txt variant="small" color={colors.muted} numberOfLines={1} style={{ marginTop: 2, fontSize: 11.5 }}>
          {sublabel}
        </Txt>
      ) : null}
      {badge ? (
        <View style={styles.tileBadge}>
          <Txt style={{ fontFamily: 'DMSans_700Bold', fontSize: 10.5, color: colors.cream }}>{badge}</Txt>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 2,
    minHeight: 58,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tile: {
    flex: 1,
    minWidth: 140,
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 13,
    minHeight: 112,
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileBadge: {
    position: 'absolute',
    top: 11,
    right: 11,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default MenuRow;
