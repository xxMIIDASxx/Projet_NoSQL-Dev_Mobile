import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Screen, { AppHeader } from '../../components/Screen';
import { SegmentedTabs } from '../../components/Controls';
import OrderCard, { CountPill } from '../../components/OrderCard';
import Txt from '../../components/Txt';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { api, errorMessage } from '../../lib/api';
import { ORDER_STATUS, formatMoney } from '../../lib/format';
import { colors } from '../../theme';

const TABS = [
  { key: 'ALL', label: 'Toutes' },
  { key: 'EN_ATTENTE', label: 'En attente' },
  { key: 'EN_LIVRAISON', label: 'En route' },
  { key: 'LIVREE', label: 'Livrées' },
  { key: 'ANNULEE', label: 'Annulées' },
];

export default function ClientOrdersScreen({ navigation }) {
  const { snapshot } = useAuth();
  const [tab, setTab] = useState('ALL');

  const { data, loading, refreshing, error, fromCache, refresh, reload } = useApi(
    () => api.get('/orders/mine').then((res) => res.data),
    [],
    {
      fallback: async () => {
        const cached = snapshot?.commandes;
        return Array.isArray(cached) ? cached : null;
      },
    },
  );
  useReloadOnFocus(reload);

  const orders = useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const counts = useMemo(() => {
    const map = { ALL: orders.length };
    orders.forEach((o) => {
      map[o.statut] = (map[o.statut] || 0) + 1;
    });
    return map;
  }, [orders]);

  const filtered = useMemo(
    () => (tab === 'ALL' ? orders : orders.filter((o) => o.statut === tab)),
    [orders, tab],
  );

  const totalDelivered = useMemo(
    () => orders.filter((o) => o.statut === 'LIVREE').reduce((sum, o) => sum + (o.montantLivre || 0), 0),
    [orders],
  );
  const totalDue = useMemo(
    () => orders.filter((o) => o.statut === 'LIVREE').reduce((sum, o) => sum + (o.resteAPayer || 0), 0),
    [orders],
  );

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={
        <AppHeader
          brand
          title="Mes commandes"
          subtitle="Suivi en direct & reçus numériques"
          right={
            <View style={styles.receiptIcon}>
              <Txt style={{ fontFamily: 'DMSans_700Bold', fontSize: 11, color: colors.burgundy }}>0 papier</Txt>
            </View>
          }
        />
      }
    >
      {orders.length > 0 ? (
        <View style={styles.summaryRow}>
          <View style={{ flex: 1 }}>
            <Txt variant="caption" color={colors.goldDeep}>
              Total livré
            </Txt>
            <Txt variant="h2" style={{ marginTop: 2 }}>
              {formatMoney(totalDelivered)}
            </Txt>
          </View>
          <View style={{ alignItems: 'flex-end', flex: 1 }}>
            <Txt variant="caption" color={totalDue > 0 ? colors.warn : colors.success}>
              {totalDue > 0 ? 'Reste à régler' : 'Comptes à jour'}
            </Txt>
            <Txt variant="h2" color={totalDue > 0 ? colors.warn : colors.success} style={{ marginTop: 2 }}>
              {formatMoney(totalDue)}
            </Txt>
          </View>
        </View>
      ) : null}

      <SegmentedTabs
        tabs={TABS.map((t) => ({ ...t, count: counts[t.key] || 0, label: t.label.replace('En attente', 'Attente').replace('En route', 'Route') }))}
        value={tab}
        onChange={setTab}
        style={{ marginBottom: 14 }}
      />

      {fromCache ? (
        <Notice tone="cream" icon="cloud-offline-outline" style={{ marginBottom: 12 }}>
          Historique hors-ligne : dernières commandes synchronisées sur cet appareil.
        </Notice>
      ) : null}

      {loading && !orders.length ? (
        <Loader label="Chargement de vos commandes…" />
      ) : error && !orders.length ? (
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title={orders.length === 0 ? 'Aucune commande pour l’instant' : 'Rien dans cette catégorie'}
          message={
            orders.length === 0
              ? 'Vos commandes et leurs reçus numériques apparaîtront ici dès votre premier achat.'
              : 'Changez de filtre pour consulter vos autres commandes.'
          }
          actionLabel={orders.length === 0 ? 'Découvrir le catalogue' : tab !== 'ALL' ? 'Voir toutes mes commandes' : undefined}
          onAction={orders.length === 0 ? () => navigation.navigate('ClientCatalogue') : tab !== 'ALL' ? () => setTab('ALL') : undefined}
        />
      ) : (
        <>
          <View style={styles.countRow}>
            <CountPill icon="document-text-outline" label="Commandes affichées" value={filtered.length} />
            <CountPill
              icon={tab === 'ALL' ? 'time-outline' : (ORDER_STATUS[tab]?.icon || 'time-outline')}
              label={tab === 'ALL' ? 'En cours' : ORDER_STATUS[tab]?.label}
              value={
                tab === 'ALL'
                  ? (counts.EN_ATTENTE || 0) + (counts.EN_LIVRAISON || 0)
                  : counts[tab] || 0
              }
            />
          </View>
          {filtered.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              context="client"
              onPress={() => navigation.navigate('OrderDetail', { id: order.id })}
            />
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  receiptIcon: {
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRadius: 999,
    backgroundColor: colors.goldPale,
    borderWidth: 1,
    borderColor: '#E8D29A',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.paper,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 13,
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  countRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 },
});
