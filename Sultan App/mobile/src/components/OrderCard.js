import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Txt from './Txt';
import Badge from './Badge';
import Avatar from './Avatar';
import { colors, radius, shadow } from '../theme';
import {
  formatDate,
  formatMoney,
  formatNumber,
  ORDER_STATUS,
  PAYMENT_STATUS,
  pluralize,
} from '../lib/format';

/** Carte de commande réutilisée (client, distributeur, administration). */
export function OrderCard({ order, onPress, context = 'client', style, footer }) {
  if (!order) return null;
  const status = ORDER_STATUS[order.statut] || ORDER_STATUS.EN_ATTENTE;
  const pay = PAYMENT_STATUS[order.statutPaiement] || PAYMENT_STATUS.NON_APPLICABLE;
  const showPay = ['LIVREE', 'EN_LIVRAISON'].includes(order.statut) && order.statutPaiement && order.statutPaiement !== 'NON_APPLICABLE';
  const items = (order.lignes || []).reduce((sum, l) => sum + (l.quantiteCommandee || 0), 0);
  const who =
    context === 'client'
      ? order.distributeur
        ? `Livreur : ${order.distributeur.prenom} ${order.distributeur.nom}`
        : null
      : order.client?.nomCommerce || order.client?.nomComplet || null;

  return (
    <View style={[styles.wrap, style]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Commande ${order.numero}, ${status.label}, ${formatMoney(order.montantTotal)}`}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.9, transform: [{ scale: 0.996 }] }]}
      >
        <View style={styles.top}>
          <View style={styles.iconWrap}>
            <Ionicons name="receipt-outline" size={19} color={colors.burgundy} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="title" numberOfLines={1}>
              {order.numero}
            </Txt>
            <Txt variant="small" color={colors.muted} numberOfLines={1} style={{ marginTop: 1 }}>
              {formatDate(order.dateCommande, { time: true })}
            </Txt>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt variant="price" color={colors.burgundy} style={{ fontSize: 18 }}>
              {formatMoney(order.montantTotal)}
            </Txt>
            <Txt variant="small" color={colors.muted} style={{ fontSize: 11 }}>
              {pluralize(items, 'article')}
            </Txt>
          </View>
        </View>

        <View style={styles.badges}>
          <Badge label={status.label} tone={status.tone} icon={status.icon} size="sm" />
          {showPay ? <Badge label={pay.label} tone={pay.tone} size="sm" /> : null}
          {order.modeSource === 'APP_CLIENT' ? <Badge label="Application" tone="neutral" size="sm" /> : null}
        </View>

        {who ? (
          <View style={styles.whoRow}>
            {context !== 'client' ? <Avatar name={who} size={26} tone="gold" /> : null}
            <Txt variant="small" color={colors.inkSoft} numberOfLines={1} style={{ flex: 1 }}>
              {who}
            </Txt>
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </View>
        ) : null}

        {context !== 'client' && order.adresseLivraison ? (
          <View style={styles.addressRow}>
            <Ionicons name="location-outline" size={13} color={colors.muted} />
            <Txt variant="small" color={colors.muted} numberOfLines={1} style={{ flex: 1, fontSize: 11.5 }}>
              {order.adresseLivraison}
            </Txt>
          </View>
        ) : null}

        {order.statut === 'LIVREE' && order.resteAPayer > 0.005 ? (
          <View style={styles.dueRow}>
            <Ionicons name="alert-circle-outline" size={14} color={colors.warn} />
            <Txt variant="smallMedium" color={colors.warn} style={{ fontSize: 11.5 }}>
              Reste à encaisser : {formatMoney(order.resteAPayer)}
            </Txt>
          </View>
        ) : null}

        {order.note ? (
          <View style={styles.noteRow}>
            <Ionicons name="chatbubble-ellipses-outline" size={12} color={colors.muted} />
            <Txt variant="small" color={colors.muted} numberOfLines={1} style={{ flex: 1, fontSize: 11.5, fontStyle: 'italic' }}>
              {order.note}
            </Txt>
          </View>
        ) : null}
      </Pressable>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

/** Tuile compacte « dernière livraison » pour les tableaux de bord. */
export function DeliveryTile({ order, onPress }) {
  const status = ORDER_STATUS[order.statut] || ORDER_STATUS.EN_ATTENTE;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}
    >
      <View style={[styles.tileIcon, { backgroundColor: status.bg }]}>
        <Ionicons name={status.icon} size={17} color={status.hex} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="semibold" numberOfLines={1}>
          {order.numero} · {order.client?.nomCommerce || order.client?.nomComplet}
        </Txt>
        <Txt variant="small" color={colors.muted} numberOfLines={1} style={{ fontSize: 11.5 }}>
          {formatDate(order.dateLivraison || order.dateCommande, { time: true })}
          {order.statut === 'LIVREE' && order.resteAPayer > 0.005 ? ` · reste ${formatMoney(order.resteAPayer)}` : ''}
        </Txt>
      </View>
      <Txt variant="price" color={colors.burgundy} style={{ fontSize: 16 }}>
        {formatMoney(order.statut === 'LIVREE' ? order.montantLivre || order.montantTotal : order.montantTotal, { decimals: 0 })}
      </Txt>
    </Pressable>
  );
}

/** Petit compteur / statistique en ligne. */
export function CountPill({ icon, label, value, tone = colors.burgundy }) {
  return (
    <View style={styles.pill}>
      <Ionicons name={icon} size={14} color={tone} />
      <Txt variant="small" color={colors.inkSoft} style={{ fontSize: 12 }}>
        {label}
      </Txt>
      <Txt variant="smallMedium" color={colors.ink} style={{ fontFamily: 'DMSans_700Bold', fontSize: 12 }}>
        {typeof value === 'number' ? formatNumber(value, 0) : value}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 12,
    overflow: 'hidden',
    ...shadow.soft,
  },
  card: { padding: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.goldPale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 11 },
  whoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    backgroundColor: colors.warnBg,
    borderRadius: radius.sm,
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  footer: {
    paddingHorizontal: 14,
    paddingBottom: 13,
    paddingTop: 3,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 11,
    borderRadius: radius.md,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 8,
  },
  tileIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 9,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 999,
  },
});

export default OrderCard;
