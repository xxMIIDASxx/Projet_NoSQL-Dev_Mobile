import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import Input from '../../components/Input';
import { SegmentedTabs } from '../../components/Controls';
import OrderCard, { CountPill } from '../../components/OrderCard';
import Txt from '../../components/Txt';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { useAuth } from '../../context/AuthContext';
import { api, errorMessage } from '../../lib/api';
import { ORDER_STATUS, formatMoney, normalizeText } from '../../lib/format';
import { colors, radius } from '../../theme';

const TABS = [
  { key: 'ALL', label: 'Toutes' },
  { key: 'EN_ATTENTE', label: 'Attente' },
  { key: 'EN_LIVRAISON', label: 'Route' },
  { key: 'LIVREE', label: 'Livrées' },
  { key: 'ANNULEE', label: 'Annulées' },
];

export default function AdminOrdersScreen({ navigation, route }) {
  const { snapshot } = useAuth();
  const [tab, setTab] = useState(route.params?.tab || 'ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (route.params?.tab) setTab(route.params.tab);
  }, [route.params?.tab]);

  const { data, loading, refreshing, error, fromCache, refresh, reload } = useApi(
    () => api.get('/admin/orders?limit=150').then((res) => res.data),
    [],
    { fallback: async () => (Array.isArray(snapshot?.dashboard?.recentes) ? snapshot.dashboard.recentes : null) },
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

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return orders.filter((o) => {
      if (tab !== 'ALL' && o.statut !== tab) return false;
      if (!q) return true;
      const hay = `${o.numero} ${o.client?.nomCommerce || ''} ${o.client?.nomComplet || ''} ${o.distributeur?.nom || ''} ${o.distributeur?.prenom || ''} ${o.adresseLivraison || ''}`;
      return normalizeText(hay).includes(q);
    });
  }, [orders, tab, search]);

  const totalAffiche = useMemo(() => filtered.reduce((sum, o) => sum + (Number(o.montantTotal) || 0), 0), [filtered]);
  const aAffecter = counts.EN_ATTENTE || 0;

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<AppHeader title="Commandes" subtitle="Supervision & affectation" onBack={navigation.goBack} />}
    >
      {aAffecter > 0 ? (
        <Notice tone="gold" icon="alert-circle-outline" title={`${aAffecter} commande${aAffecter > 1 ? 's' : ''} en attente d’affectation`} style={{ marginBottom: 12 }}>
          Ouvrez une commande pour l’attribuer à un distributeur : le stock sera chargé automatiquement sur son véhicule.
        </Notice>
      ) : null}

      {fromCache ? (
        <Notice tone="cream" icon="cloud-offline-outline" style={{ marginBottom: 12 }}>
          Instantané hors-ligne : seules les dernières commandes synchronisées sont visibles.
        </Notice>
      ) : null}

      <Input
        value={search}
        onChangeText={setSearch}
        placeholder="N° commande, client, distributeur…"
        icon="search-outline"
        style={{ marginBottom: 10 }}
        right={
          search ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityLabel="Effacer la recherche">
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null
        }
      />

      <SegmentedTabs
        tabs={TABS.map((t) => ({ ...t, count: counts[t.key] || 0 }))}
        value={tab}
        onChange={setTab}
        style={{ marginBottom: 12 }}
      />

      {orders.length > 0 ? (
        <View style={styles.summary}>
          <View style={{ flex: 1 }}>
            <Txt variant="caption" color={colors.goldDeep}>
              Montant affiché
            </Txt>
            <Txt variant="h2" style={{ marginTop: 2 }}>
              {formatMoney(totalAffiche, { decimals: 0 })}
            </Txt>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt variant="caption" color={colors.goldDeep}>
              Commandes
            </Txt>
            <Txt variant="h2" style={{ marginTop: 2 }}>
              {filtered.length}
            </Txt>
          </View>
        </View>
      ) : null}

      {loading && !orders.length ? (
        <Loader label="Chargement des commandes…" />
      ) : error && !orders.length ? (
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title={orders.length === 0 ? 'Aucune commande' : 'Aucun résultat'}
          message={
            orders.length === 0
              ? 'Les commandes passées par les clients apparaîtront ici.'
              : 'Aucune commande ne correspond à ce filtre ou à cette recherche.'
          }
          actionLabel={orders.length > 0 ? 'Réinitialiser les filtres' : undefined}
          onAction={orders.length > 0 ? () => { setTab('ALL'); setSearch(''); } : undefined}
        />
      ) : (
        <>
          <View style={styles.pills}>
            <CountPill icon="time-outline" label="Attente" value={counts.EN_ATTENTE || 0} />
            <CountPill icon="bicycle-outline" label="En route" value={counts.EN_LIVRAISON || 0} />
            <CountPill icon="checkmark-done-outline" label="Livrées" value={counts.LIVREE || 0} />
          </View>
          {filtered.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              context="admin"
              onPress={() => navigation.navigate('OrderDetail', { id: order.id })}
              footer={
                order.statut === 'EN_ATTENTE' && !order.distributeur ? (
                  <Txt variant="smallMedium" color={colors.warn} style={{ fontSize: 11.5, flex: 1 }}>
                    En attente d’affectation à un distributeur
                  </Txt>
                ) : order.statut === 'EN_ATTENTE' && order.distributeur ? (
                  <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, flex: 1 }}>
                    Affectée à {order.distributeur.prenom} {order.distributeur.nom}
                  </Txt>
                ) : ORDER_STATUS[order.statut] ? (
                  <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, flex: 1 }}>
                    {ORDER_STATUS[order.statut].label} · {formatMoney(order.montantTotal)}
                  </Txt>
                ) : null
              }
            />
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 12,
    paddingHorizontal: 15,
    marginBottom: 10,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 },
});
