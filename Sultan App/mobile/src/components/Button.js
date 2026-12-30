import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Txt from './Txt';
import { colors, gradients, radius, shadow } from '../theme';

const SIZES = {
  sm: { height: 38, paddingHorizontal: 14, fontSize: 13, icon: 16, gap: 6, radius: radius.sm },
  md: { height: 48, paddingHorizontal: 18, fontSize: 14.5, icon: 18, gap: 8, radius: radius.md },
  lg: { height: 54, paddingHorizontal: 22, fontSize: 15.5, icon: 20, gap: 9, radius: radius.lg },
};

const VARIANTS = {
  primary: {
    gradient: gradients.burgundy,
    text: colors.cream,
    border: 'transparent',
    shadow: shadow.float,
  },
  gold: {
    gradient: gradients.gold,
    text: colors.burgundyDeep,
    border: 'transparent',
    shadow: shadow.card,
  },
  outline: { bg: 'transparent', text: colors.burgundy, border: colors.burgundy },
  outlineGold: { bg: 'transparent', text: colors.goldPale, border: colors.gold },
  soft: { bg: colors.paper, text: colors.burgundy, border: colors.line, shadow: shadow.soft },
  cream: { bg: colors.cream, text: colors.burgundy, border: 'transparent' },
  danger: { bg: colors.danger, text: colors.white, border: 'transparent' },
  dangerSoft: { bg: colors.dangerBg, text: colors.danger, border: '#F2C4BF' },
  successSoft: { bg: colors.successBg, text: colors.success, border: '#BFE3CF' },
  dark: { bg: colors.ink, text: colors.cream, border: 'transparent' },
  ghost: { bg: 'transparent', text: colors.burgundy, border: 'transparent' },
};

/**
 * Bouton Sultan Tea : primary (dégradé bordeaux), gold, outline, soft, danger, ghost…
 */
export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  disabled = false,
  fullWidth = true,
  style,
  textStyle,
  children,
  ...rest
}) {
  const s = SIZES[size] || SIZES.md;
  const v = VARIANTS[variant] || VARIANTS.primary;
  const textColor = v.text;
  const isDisabled = disabled || loading;

  const inner = (
    <View style={styles.inner}>
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : icon ? (
        <Ionicons name={icon} size={s.icon} color={textColor} />
      ) : null}
      {title ? (
        <Txt
          numberOfLines={1}
          style={[
            styles.label,
            { color: textColor, fontSize: s.fontSize, lineHeight: s.fontSize + 5 },
            textStyle,
          ]}
        >
          {title}
        </Txt>
      ) : (
        children
      )}
      {iconRight && !loading ? <Ionicons name={iconRight} size={s.icon} color={textColor} /> : null}
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={typeof title === 'string' ? title : rest.accessibilityLabel}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        { alignSelf: fullWidth ? 'stretch' : 'flex-start' },
        isDisabled && { opacity: 0.5 },
        pressed && !isDisabled && { opacity: 0.88, transform: [{ scale: 0.993 }] },
        style,
      ]}
      {...rest}
    >
      {v.gradient ? (
        <LinearGradient
          colors={v.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.base,
            {
              height: s.height,
              paddingHorizontal: s.paddingHorizontal,
              borderRadius: s.radius,
              borderColor: v.border,
            },
            v.shadow,
          ]}
        >
          {inner}
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.base,
            {
              height: s.height,
              paddingHorizontal: s.paddingHorizontal,
              borderRadius: s.radius,
              backgroundColor: v.bg,
              borderColor: v.border,
              borderWidth: variant === 'ghost' ? 0 : 1.2,
            },
            v.shadow,
          ]}
        >
          {inner}
        </View>
      )}
    </Pressable>
  );
}

/** Bouton icône circulaire (retour, fermeture, en-tête…). */
export function IconButton({
  icon,
  onPress,
  variant = 'light',
  size = 40,
  iconSize,
  color,
  style,
  disabled,
  accessibilityLabel,
  ...rest
}) {
  const palette = {
    light: { bg: colors.paper, border: colors.line, icon: colors.ink },
    soft: { bg: colors.creamDark, border: 'transparent', icon: colors.inkSoft },
    burgundy: { bg: colors.burgundy, border: 'transparent', icon: colors.cream },
    gold: { bg: colors.goldPale, border: '#E8D29A', icon: colors.burgundy },
    glass: { bg: 'rgba(36, 8, 10, 0.52)', border: 'rgba(255,255,255,0.22)', icon: colors.cream },
    ghost: { bg: 'transparent', border: 'transparent', icon: colors.inkSoft },
  }[variant] || { bg: colors.paper, border: colors.line, icon: colors.ink };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || icon}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.iconBtn,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: palette.border === 'transparent' ? 0 : 1,
        },
        disabled && { opacity: 0.45 },
        pressed && { opacity: 0.8, transform: [{ scale: 0.96 }] },
        style,
      ]}
      {...rest}
    >
      <Ionicons name={icon} size={iconSize || Math.round(size * 0.5)} color={color || palette.icon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 0,
    justifyContent: 'center',
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: {
    fontFamily: 'DMSans_700Bold',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  iconBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default Button;
