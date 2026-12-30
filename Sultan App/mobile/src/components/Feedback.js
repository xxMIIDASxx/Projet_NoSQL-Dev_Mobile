import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Txt from './Txt';
import { Button } from './Button';
import { colors, radius } from '../theme';

/** Chargement centré. */
export function Loader({ label = 'Chargement…', style, color = colors.burgundy, light = false }) {
  return (
    <View style={[styles.center, style]}>
      <ActivityIndicator size="large" color={light ? colors.goldLight : color} />
      {label ? (
        <Txt variant="small" color={light ? colors.goldPale : colors.muted} style={{ marginTop: 10 }}>
          {label}
        </Txt>
      ) : null}
    </View>
  );
}

/** Encart d'erreur (formulaires, actions). */
export function InlineError({ message, style }) {
  if (!message) return null;
  return (
    <View style={[styles.errorBox, style]}>
      <Ionicons name="alert-circle" size={18} color={colors.danger} />
      <Txt variant="smallMedium" color={colors.danger} style={{ flex: 1 }}>
        {message}
      </Txt>
    </View>
  );
}

/** Encart d'information / succès / avertissement. */
export function Notice({ tone = 'info', title, children, icon, style }) {
  const palettes = {
    info: { bg: colors.infoBg, border: '#C4DCEC', fg: colors.info, icon: 'information-circle' },
    success: { bg: colors.successBg, border: '#BFE3CF', fg: colors.success, icon: 'checkmark-circle' },
    warn: { bg: colors.warnBg, border: '#F1D9A8', fg: colors.warn, icon: 'alert-circle' },
    danger: { bg: colors.dangerBg, border: '#F2C4BF', fg: colors.danger, icon: 'close-circle' },
    gold: { bg: colors.goldPale, border: '#E8D29A', fg: colors.goldDeep, icon: 'sparkles' },
    cream: { bg: colors.cream, border: colors.line, fg: colors.inkSoft, icon: 'information-circle-outline' },
  };
  const p = palettes[tone] || palettes.info;
  return (
    <View style={[styles.notice, { backgroundColor: p.bg, borderColor: p.border }, style]}>
      <Ionicons name={icon || p.icon} size={19} color={p.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        {title ? (
          <Txt variant="semibold" color={p.fg} style={{ marginBottom: children ? 2 : 0 }}>
            {title}
          </Txt>
        ) : null}
        {typeof children === 'string' ? (
          <Txt variant="small" color={colors.ink} style={{ lineHeight: 18.5 }}>
            {children}
          </Txt>
        ) : (
          children
        )}
      </View>
    </View>
  );
}

/** État vide illustré avec action optionnelle. */
export function EmptyState({ icon = 'leaf-outline', title, message, actionLabel, onAction, style, compact = false }) {
  return (
    <View style={[styles.empty, compact && { paddingVertical: 22 }, style]}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={colors.goldDeep} />
      </View>
      <Txt variant="h3" align="center" style={{ marginTop: 12 }}>
        {title}
      </Txt>
      {message ? (
        <Txt variant="small" color={colors.muted} align="center" style={{ marginTop: 6, maxWidth: 320 }}>
          {message}
        </Txt>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} onPress={onAction} variant="outline" size="sm" fullWidth={false} style={{ marginTop: 14 }} />
      ) : null}
    </View>
  );
}

/** État d'erreur de chargement avec bouton « Réessayer ». */
export function ErrorState({ message = 'Impossible de charger les données.', onRetry, style }) {
  return (
    <View style={[styles.empty, style]}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.dangerBg }]}>
        <Ionicons name="cloud-offline-outline" size={28} color={colors.danger} />
      </View>
      <Txt variant="h3" align="center" style={{ marginTop: 12 }}>
        Oups, un imprévu
      </Txt>
      <Txt variant="small" color={colors.muted} align="center" style={{ marginTop: 6, maxWidth: 320 }}>
        {message}
      </Txt>
      {onRetry ? (
        <Button title="Réessayer" icon="refresh" onPress={onRetry} variant="outline" size="sm" fullWidth={false} style={{ marginTop: 14 }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 44 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.dangerBg,
    borderColor: '#F2C4BF',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  emptyIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.goldPale,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
