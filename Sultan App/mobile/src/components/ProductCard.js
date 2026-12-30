import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Txt from './Txt';
import Badge from './Badge';
import ProductImage from './ProductImage';
import { colors, radius, shadow } from '../theme';
import { formatMoney, formatNumber } from '../lib/format';

/** Carte produit du catalogue (grille 2 colonnes). */
export function ProductCard({ product, onPress, onAdd, width, style }) {
  const available = Boolean(product.disponible);
  const note = product.fiche?.noteMoyenne;
  return (
    <View style={[styles.card, { width }, style]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${product.libelle}, ${formatMoney(product.prixUnitaire)}`}
        style={({ pressed }) => [styles.press, pressed && { opacity: 0.92 }]}
      >
        <View style={styles.imageWrap}>
          <ProductImage product={product} rounded={0} style={{ width: '100%', aspectRatio: 1 }} />
          {!available ? (
            <View style={styles.outBadge}>
              <Badge label="Rupture" tone="danger" size="sm" />
            </View>
          ) : null}
          {note ? (
            <View style={styles.rating}>
              <Ionicons name="star" size={11} color={colors.goldLight} />
              <Txt style={{ fontFamily: 'DMSans_700Bold', fontSize: 11, color: colors.cream }}>
                {formatNumber(note, 1)}
              </Txt>
            </View>
          ) : null}
        </View>
        <View style={styles.body}>
          <Txt variant="caption" color={colors.goldDeep} numberOfLines={1} style={{ fontSize: 9.5 }}>
            {product.famille}
          </Txt>
          <Txt variant="title" numberOfLines={2} style={styles.title}>
            {product.libelle}
          </Txt>
          <View style={styles.footer}>
            <Txt variant="price" color={colors.burgundy} numberOfLines={1} style={{ fontSize: 17 }}>
              {formatMoney(product.prixUnitaire)}
            </Txt>
          </View>
          <Txt variant="small" color={available ? colors.muted : colors.danger} numberOfLines={1} style={{ fontSize: 11 }}>
            {available ? `${product.conditionnement} · ${product.stockEntrepot} en stock` : 'Indisponible'}
          </Txt>
        </View>
      </Pressable>
      {available && onAdd ? (
        <Pressable
          onPress={() => onAdd(product)}
          accessibilityRole="button"
          accessibilityLabel={`Ajouter ${product.libelle} au panier`}
          hitSlop={6}
          style={({ pressed }) => [styles.addBtn, pressed && { backgroundColor: colors.goldDeep, transform: [{ scale: 0.94 }] }]}
        >
          <Ionicons name="add" size={21} color={colors.cream} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow.card,
  },
  press: { borderRadius: radius.lg, overflow: 'hidden' },
  imageWrap: {
    width: '100%',
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.burgundyDeep,
  },
  outBadge: { position: 'absolute', top: 8, left: 8 },
  rating: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(24, 7, 8, 0.62)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  body: { paddingHorizontal: 11, paddingTop: 10, paddingBottom: 11 },
  title: { fontSize: 14.5, lineHeight: 19, minHeight: 38, marginTop: 3 },
  footer: { flexDirection: 'row', alignItems: 'center', marginTop: 5, marginBottom: 2 },
  addBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.burgundy,
    borderWidth: 1.5,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.float,
  },
});

export default ProductCard;
