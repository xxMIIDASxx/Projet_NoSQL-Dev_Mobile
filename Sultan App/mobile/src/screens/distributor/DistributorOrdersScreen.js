import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SegmentedTabs } from '../../components/Controls';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import { OrderCard } from '../../components/OrderCard';
import Screen, { AppHeader } from '../../components/Screen';
import { useApi } from '../../hooks/useApi';
import useReloadOnFocus from '../../hooks/useReloadOnFocus';
import { api, errorMessage } from '../../lib/api';

const ORDER_TABS = [
  { key: 'available', label: 'À prendre' },
  { key: 'active', label: 'En livraison' },
  { key: 'history', label: 'Historique' },
];

export default function DistributorOrdersScreen({ navigation, route }) {
  const [tab, setTab] = useState(route.params?.tab || 'available');
  useEffect(() => {
    if (route.params?.tab) setTab(route.params.tab);
  }, [route.params?.tab]);
  const routeRequest = useApi(() => api.get('/distributor/route').then((res) => res.data), []);
  const historyRequest = useApi(
    () => api.get('/distributor/history?limit=80').then((res) => res.data),
    [],
  );
  useReloadOnFocus(routeRequest.silentReload);
  useReloadOnFocus(historyRequest.silentReload);

  const refreshAll = useCallback(
    () => Promise.all([routeRequest.refresh(), historyRequest.refresh()]),
    [routeRequest.refresh, historyRequest.refresh],
  );
  const routeData = routeRequest.data;
  const available = routeData?.commandesDisponibles || [];
  const active = routeData?.commandesActives || [];
  const history = (Array.isArray(historyRequest.data) ? historyRequest.data : historyRequest.data?.commandes || [])
    .filter((order) => ['LIVREE', 'ANNULEE'].includes(order.statut));
  const orders = tab === 'available' ? available : tab === 'active' ? active : history;
  const currentRequest = tab === 'history' ? historyRequest : routeRequest;
  const countForTab = (key) => (
    key === 'available'
      ? available.length
      : key === 'active'
        ? active.length
        : history.length
  );

  return (
    <Screen
      refreshing={routeRequest.refreshing || historyRequest.refreshing}
      onRefresh={refreshAll}
      header={<AppHeader brand title="Commandes" subtitle="Prise en charge et livraisons" />}
    >
      <SegmentedTabs
        tabs={ORDER_TABS.map((item) => ({ ...item, count: countForTab(item.key) }))}
        value={tab}
        onChange={setTab}
        style={{ marginTop: 14, marginBottom: 13 }}
      />
      {tab === 'available' ? (
        <Notice tone="cream" icon="information-circle-outline" style={{ marginBottom: 12 }}>
          Ces commandes ont été créées par les clients. Prenez en charge une commande pour la préparer à la livraison.
        </Notice>
      ) : null}
      {currentRequest.loading && !currentRequest.data ? <Loader label="Chargement des commandes…" /> : null}
      {currentRequest.error && !currentRequest.data ? (
        <ErrorState message={errorMessage(currentRequest.error)} onRetry={currentRequest.reload} />
      ) : null}
      {!currentRequest.loading && !currentRequest.error && orders.length === 0 ? (
        <EmptyState
          icon={tab === 'history' ? 'time-outline' : 'receipt-outline'}
          title={tab === 'available' ? 'Aucune commande à prendre' : tab === 'active' ? 'Aucune livraison en cours' : 'Aucun historique'}
          message={
            tab === 'available'
              ? 'Les nouvelles commandes de vos secteurs apparaîtront ici.'
              : tab === 'active'
                ? 'Les commandes prises en charge apparaîtront ici.'
                : 'Vos commandes livrées ou annulées apparaîtront ici.'
          }
        />
      ) : null}
      {orders.map((order) => (
        <OrderCard
          key={order.id}
          order={order}
          context="distributor"
          onPress={() => navigation.navigate('CourierOrderDetail', { id: order.id })}
          style={styles.order}
        />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  order: { marginBottom: 1 },
});
