import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Txt from './Txt';
import { colors, radius } from '../theme';
import { FAMILLE_META } from '../lib/format';
import { FALLBACK_ART, productArt } from '../lib/productArt';

/**
 * Visuel produit : photo officielle Sultan Tea embarquée dans l'app (par référence,
 * voir lib/productArt.js), sinon image distante (imageUrl), sinon composition de repli par famille.
 */
export function ProductImage({ product, style, rounded = radius.lg, contentFit = 'cover', transition = 180 }) {
  const art = productArt(product?.refThe);
  if (art) {
    return (
      <View style={[styles.wrap, { borderRadius: rounded, backgroundColor: colors.burgundyDeep }, style]}>
        <Image source={art} style={StyleSheet.absoluteFill} contentFit={contentFit} transition={transition} />
      </View>
    );
  }

  if (product?.imageUrl) {
    return (
      <View style={[styles.wrap, { borderRadius: rounded, backgroundColor: colors.creamDark }, style]}>
        <Image
          source={{ uri: product.imageUrl }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          transition={transition}
        />
      </View>
    );
  }

  const palette = FALLBACK_ART[product?.famille] || ['#611019', '#2A0509'];
  const meta = FAMILLE_META[product?.famille] || { icon: 'leaf-outline' };
  return (
    <View style={[styles.wrap, { borderRadius: rounded }, style]}>
      <LinearGradient colors={palette} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fallback}>
        <Ionicons name={meta.icon} size={34} color={colors.goldLight} />
        <Txt variant="caption" color={colors.goldLight} style={{ marginTop: 6, letterSpacing: 2 }}>
          SULTAN TEA
        </Txt>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 10 },
});

export default ProductImage;
