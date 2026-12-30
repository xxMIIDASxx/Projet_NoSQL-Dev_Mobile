import React from 'react';
import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

const LOGO = require('../../assets/logo.png');
const LOGO_SMALL = require('../../assets/logo-small.png');

/** Logo officiel Sultan Tea (bordeaux, couronne et lettrage or). */
export function Logo({ size = 'md', style }) {
  const dims = {
    sm: { width: 34, height: 29 },
    md: { width: 46, height: 40 },
    lg: { width: 110, height: 95 },
    xl: { width: 170, height: 146 },
  }[size] || { width: 46, height: 40 };
  return (
    <Image
      source={size === 'sm' ? LOGO_SMALL : LOGO}
      style={[styles.logo, dims, style]}
      contentFit="contain"
      accessibilityLabel="Sultan Tea"
      transition={120}
    />
  );
}

const styles = StyleSheet.create({
  logo: { alignSelf: 'center' },
});

export default Logo;
