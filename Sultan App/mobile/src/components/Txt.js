import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors, fonts } from '../theme';

/** Texte typographié Sultan Tea (Playfair pour les titres, DM Sans pour le reste). */
export function Txt({ variant = 'body', color, align, style, children, ...rest }) {
  return (
    <Text
      {...rest}
      style={[styles[variant] || styles.body, color ? { color } : null, align ? { textAlign: align } : null, style]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  display: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 40,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  h1: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 34,
    color: colors.ink,
    letterSpacing: -0.2,
  },
  h2: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 28,
    color: colors.ink,
  },
  h3: {
    fontFamily: fonts.displaySemi,
    fontSize: 18,
    lineHeight: 24,
    color: colors.ink,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 15.5,
    lineHeight: 21,
    color: colors.ink,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 14.5,
    lineHeight: 21,
    color: colors.ink,
  },
  bodyMedium: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  semibold: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  small: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.inkSoft,
  },
  smallMedium: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.inkSoft,
  },
  caption: {
    fontFamily: fonts.semibold,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.inkSoft,
  },
  price: {
    fontFamily: fonts.display,
    fontSize: 19,
    lineHeight: 24,
    color: colors.burgundy,
  },
  priceLarge: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    color: colors.burgundy,
  },
  mono: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
    color: colors.inkSoft,
  },
  button: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    lineHeight: 20,
    letterSpacing: 0.2,
    color: colors.cream,
  },
  link: {
    fontFamily: fonts.semibold,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.burgundy,
  },
});

export default Txt;
