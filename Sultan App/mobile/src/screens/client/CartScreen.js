import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import ProductImage from '../../components/ProductImage';
import QtyStepper from '../../components/QtyStepper';
import Txt from '../../components/Txt';
import { Button } from '../../components/Button';
import { Card, Divider } from '../../components/Card';
import Badge from '../../components/Badge';
import { EmptyState, Loader, Notice } from '../../components/Feedback';
import { KeyValue } from '../../components/DataDisplay';
import { useCart } from '../../context/CartContext';
import { formatMoney, formatNumber, pluralize } from '../../lib/format';
import { colors, radius, shadow } from '../../theme';

export default function CartScreen({ navigation }) {
  const { items, count, lines, total, ready, setQty, remove, clear } = useCart();

  const { totalHt, tvaAmount } = useMemo(() => {
    const ht = items.reduce((sum, item) => {
      const tva = Number(item.tva) || 0;
      return sum + (item.prixUnitaire / (1 + tva / 100)) * item.quantite;
    }, 0);
    return { totalHt: ht, tvaAmount: total - ht };
  }, [items, total]);

  return (
    <Screen
      header={
        <AppHeader
          brand
          title="Mon panier"
          subtitle={items.length ? `${pluralize(lines, 'thé')} · ${pluralize(count, 'unité')}` : 'Votre sélection Sultan Tea'}
          right={
            items.length ? (
              <Pressable onPress={clear} hitSlop={8} accessibilityRole="button" style={styles.clearBtn}>
                <Ionicons name="trash-outline" size={15} color={colors.danger} />
                <Txt variant="smallMedium" color={colors.danger} style={{ fontSize: 12 }}>
                  Vider
                </Txt>
              </Pressable>
            ) : null
          }
        />
      }
      footer={
        items.length ? (
          <View style={styles.footer}>
            <View style={{ flex: 1 }}>
              <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                Total TTC · {pluralize(count, 'article')}
              </Txt>
              <Txt variant="priceLarge" style={{ fontSize: 25, lineHeight: 31 }}>
                {formatMoney(total)}
              </Txt>
            </View>
            <Button
              title="Commander"
              icon="arrow-forward-outline"
              onPress={() => navigation.navigate('Checkout')}
              style={{ flex: 1, maxWidth: 230 }}
            />
          </View>
        ) : null
      }
    >
      {!ready ? (
        <Loader label="Chargement de votre panier…" />
      ) : items.length === 0 ? (
        <EmptyState
          icon="bag-handle-outline"
          title="Votre panier est encore vide"
          message="Parcourez la collection Sultan Tea et ajoutez vos thés favoris. Ils vous attendent sagement dans votre panier."
          actionLabel="Découvrir les thés"
          onAction={() => navigation.navigate('ClientCatalogue')}
        />
      ) : (
        <>
          <View style={styles.steps}>
            <View style={styles.step}>
              <View style={[styles.stepDot, styles.stepDotActive]}>
                <Txt style={styles.stepNumActive}>1</Txt>
              </View>
              <Txt variant="smallMedium" color={colors.burgundy} style={{ fontSize: 12 }}>
                Panier
              </Txt>
            </View>
            <View style={styles.stepLine} />
            <View style={styles.step}>
              <View style={styles.stepDot}>
                <Txt style={styles.stepNum}>2</Txt>
              </View>
              <Txt variant="small" color={colors.muted} style={{ fontSize: 12 }}>
                Livraison
              </Txt>
            </View>
            <View style={styles.stepLine} />
            <View style={styles.step}>
              <View style={styles.stepDot}>
                <Txt style={styles.stepNum}>3</Txt>
              </View>
              <Txt variant="small" color={colors.muted} style={{ fontSize: 12 }}>
                Réception
              </Txt>
            </View>
          </View>

          <View style={styles.listCard}>
            {items.map((item, index) => (
              <View key={item.articleId} style={[styles.item, index === items.length - 1 && { borderBottomWidth: 0, paddingBottom: 2 }]}>
                <ProductImage
                  product={{ refThe: item.refThe, famille: item.famille, imageUrl: item.imageUrl }}
                  style={styles.thumb}
                  rounded={radius.md}
                />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                    <View style={{ flex: 1 }}>
                      <Txt variant="semibold" numberOfLines={2} style={{ lineHeight: 19 }}>
                        {item.libelle}
                      </Txt>
                      <Txt variant="caption" color={colors.goldDeep} style={{ marginTop: 3, fontSize: 9.5 }}>
                        {item.famille}
                      </Txt>
                    </View>
                    <Pressable
                      onPress={() => remove(item.articleId)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Retirer ${item.libelle} du panier`}
                      style={styles.removeBtn}
                    >
                      <Ionicons name="close" size={15} color={colors.muted} />
                    </Pressable>
                  </View>
                  <Txt variant="small" color={colors.muted} style={{ marginTop: 4, fontSize: 11.5 }}>
                    {formatMoney(item.prixUnitaire)} l’unité
                  </Txt>
                  <View style={styles.itemBottom}>
                    <QtyStepper
                      value={item.quantite}
                      onChange={(q) => setQty(item.articleId, q)}
                      min={1}
                      max={Math.min(item.stock || 99, 99)}
                      size="sm"
                    />
                    <Txt variant="price" style={{ fontSize: 17 }}>
                      {formatMoney(item.prixUnitaire * item.quantite)}
                    </Txt>
                  </View>
                  {item.quantite >= (item.stock || 99) ? (
                    <Txt variant="small" color={colors.warn} style={{ marginTop: 5, fontSize: 11 }}>
                      Stock maximum atteint ({item.stock} unités).
                    </Txt>
                  ) : null}
                </View>
              </View>
            ))}
          </View>

          <Card style={{ marginTop: 14 }}>
            <Txt variant="h3" style={{ marginBottom: 8 }}>
              Récapitulatif
            </Txt>
            <KeyValue label="Sous-total HT" value={formatMoney(totalHt)} />
            <KeyValue label="TVA" value={formatMoney(tvaAmount)} />
            <Divider style={{ marginVertical: 8 }} />
            <KeyValue label="Total TTC" value={formatMoney(total)} strong />
            <View style={styles.payRow}>
              <Ionicons name="cash-outline" size={15} color={colors.success} />
              <Txt variant="smallMedium" color={colors.success} style={{ flex: 1, fontSize: 12 }}>
                Paiement à la livraison auprès de votre distributeur
              </Txt>
            </View>
          </Card>

          <Notice tone="gold" icon="phone-portrait-outline" style={{ marginTop: 14 }}>
            Votre commande est enregistrée dans l’application. Vous recevrez un reçu numérique dès sa livraison —
            aucun papier, aucune impression.
          </Notice>

          <View style={{ marginTop: 14 }}>
            <Button
              title="Continuer mes achats"
              icon="storefront-outline"
              variant="soft"
              onPress={() => navigation.navigate('ClientCatalogue')}
            />
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: '#F2C4BF',
  },
  steps: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, paddingHorizontal: 4 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.creamDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: { backgroundColor: colors.burgundy },
  stepNum: { fontFamily: 'DMSans_700Bold', fontSize: 11, color: colors.muted },
  stepNumActive: { fontFamily: 'DMSans_700Bold', fontSize: 11, color: colors.cream },
  stepLine: { flex: 1, height: 1, backgroundColor: colors.line, marginHorizontal: 8 },
  listCard: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    ...shadow.soft,
  },
  item: {
    flexDirection: 'row',
    gap: 11,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  thumb: { width: 76, height: 76, marginTop: 2 },
  removeBtn: {
    width: 25,
    height: 25,
    borderRadius: 13,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 9,
    gap: 8,
  },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.successBg,
    borderRadius: radius.sm,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 10,
  },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
