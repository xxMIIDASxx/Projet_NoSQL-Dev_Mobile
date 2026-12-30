import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Txt from './Txt';
import { colors, gradients, radius, shadow } from '../theme';
import { clampPercent } from '../lib/format';

/** En-tête de section avec action optionnelle. */
export function SectionHeader({ title, subtitle, actionLabel, onAction, icon, style, light = false }) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          {icon ? <Ionicons name={icon} size={17} color={light ? colors.goldLight : colors.goldDeep} /> : null}
          <Txt variant="h3" color={light ? colors.cream : colors.ink}>
            {title}
          </Txt>
        </View>
        {subtitle ? (
          <Txt variant="small" color={light ? colors.goldPale : colors.muted} style={{ marginTop: 2 }}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} style={({ pressed }) => [styles.sectionAction, pressed && { opacity: 0.65 }]}>
          <Txt variant="link" color={light ? colors.goldLight : colors.burgundy}>
            {actionLabel}
          </Txt>
          <Ionicons name="chevron-forward" size={14} color={light ? colors.goldLight : colors.burgundy} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Barre de progression (objectifs, avancement). */
export function ProgressBar({ value, color = colors.gold, height = 8, track = colors.creamDark, style, gradient }) {
  const pct = clampPercent(value);
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }, style]}>
      <View style={{ width: `${pct}%`, height: '100%', borderRadius: height / 2, overflow: 'hidden' }}>
        {gradient ? (
          <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
        ) : (
          <View style={{ flex: 1, backgroundColor: color }} />
        )}
      </View>
    </View>
  );
}

/** Carte indicateur (KPI). */
export function StatCard({ label, value, sub, icon, variant = 'light', onPress, style, right, iconColor }) {
  const v = {
    light: {
      bg: colors.paper,
      border: colors.line,
      label: colors.muted,
      value: colors.ink,
      sub: colors.muted,
      iconBg: colors.goldPale,
      icon: colors.goldDeep,
    },
    gold: {
      bg: colors.goldPale,
      border: '#E8D29A',
      label: colors.goldDeep,
      value: colors.burgundyDeep,
      sub: colors.inkSoft,
      iconBg: 'rgba(255,255,255,0.55)',
      icon: colors.burgundy,
    },
    dark: {
      bg: 'rgba(255,255,255,0.10)',
      border: 'rgba(255,255,255,0.16)',
      label: colors.goldLight,
      value: colors.cream,
      sub: colors.goldPale,
      iconBg: 'rgba(255,255,255,0.12)',
      icon: colors.goldLight,
    },
  }[variant] || {};
  const p = v || {};
  const isDark = variant === 'dark';

  const content = (
    <>
      <View style={styles.statTop}>
        <Txt variant="caption" color={p.label} style={{ flex: 1, letterSpacing: 0.8 }} numberOfLines={1}>
          {label}
        </Txt>
        {right ||
          (icon ? (
            <View style={[styles.statIcon, { backgroundColor: p.iconBg }]}>
              <Ionicons name={icon} size={16} color={iconColor || p.icon} />
            </View>
          ) : null)}
      </View>
      <Txt
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          fontFamily: 'PlayfairDisplay_700Bold',
          fontSize: 22,
          lineHeight: 27,
          color: p.value,
          marginTop: 6,
        }}
      >
        {value}
      </Txt>
      {sub ? (
        <Txt variant="small" color={p.sub} numberOfLines={2} style={{ marginTop: 3, fontSize: 11.5, lineHeight: 15.5 }}>
          {sub}
        </Txt>
      ) : null}
    </>
  );

  const baseStyle = [
    styles.stat,
    { backgroundColor: p.bg, borderColor: p.border },
    variant !== 'dark' && !onPress ? shadow.soft : null,
    style,
  ];

  if (!onPress) return <View style={baseStyle}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [baseStyle, pressed && { opacity: 0.86, transform: [{ scale: 0.99 }] }]}
    >
      {content}
    </Pressable>
  );
}

/** Ligne clé / valeur (reçus, récapitulatifs). */
export function KeyValue({ label, value, strong = false, tone, icon, style, numberOfLines, valueStyle }) {
  const toneColor =
    { danger: colors.danger, success: colors.success, warn: colors.warn, muted: colors.muted, gold: colors.goldDeep }[tone] ||
    colors.ink;
  return (
    <View style={[styles.kv, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1, paddingRight: 10 }}>
        {icon ? <Ionicons name={icon} size={14} color={colors.muted} /> : null}
        <Txt variant="small" color={colors.muted} style={{ flexShrink: 1 }}>
          {label}
        </Txt>
      </View>
      <Txt
        variant={strong ? 'title' : 'bodyMedium'}
        color={tone ? toneColor : colors.ink}
        numberOfLines={numberOfLines}
        style={[{ textAlign: 'right', flexShrink: 1 }, valueStyle]}
      >
        {value}
      </Txt>
    </View>
  );
}

/** Bloc héro bordeaux (dégradé) réutilisable. */
export function HeroGradient({ children, style, colors: grad = gradients.hero }) {
  return (
    <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, style]}>
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  stat: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 13,
    minHeight: 96,
  },
  statTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kv: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 4.5,
  },
  hero: {
    borderRadius: radius.xl,
    padding: 20,
    overflow: 'hidden',
    ...shadow.float,
  },
});
