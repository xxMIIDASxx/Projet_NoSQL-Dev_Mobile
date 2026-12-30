import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import { HeroGradient, SectionHeader, StatCard, ProgressBar } from '../../components/DataDisplay';
import { ActionTile } from '../../components/ListRow';
import { Card } from '../../components/Card';
import { OrderCard } from '../../components/OrderCard';
import Txt from '../../components/Txt';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { useAuth } from '../../context/AuthContext';
import { api, errorMessage } from '../../lib/api';
import {
  clampPercent,
  currentMonth,
  formatMoney,
  formatMoneyCompact,
  formatNumber,
  monthLabel,
  pluralize,
} from '../../lib/format';
import { colors } from '../../theme';

export default function DistributorHomeScreen({ navigation }) {
  const { user } = useAuth();
  const firstName = user?.distributeur?.prenom || user?.nomComplet?.split(' ')[0] || 'Livreur';
  const month = currentMonth();
  const { data, loading, refreshing, error, fromCache, refresh, reload } = useApi(
    () => api.get(`/distributor/overview?month=${month}`).then((res) => res.data),
    [month],
  );
  useReloadOnFocus(reload);

  const header = (
    <AppHeader
      brand
      title="Tournée"
      subtitle={data?.mois ? `Activité · ${monthLabel(data.mois)}` : `Bienvenue, ${firstName}`}
    />
  );

  if (loading && !data) {
    return (
      <Screen header={header}>
        <Loader label="Chargement de votre tournée…" />
      </Screen>
    );
  }
  if (error && !data) {
    return (
      <Screen header={header}>
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      </Screen>
    );
  }
  if (!data) return null;

  const k = data.kpis || {};
  const ca = Number(k.chiffreAffairesMois) || 0;
  const objectif = Number(k.objectifMensuel) || 0;
  const progression = objectif > 0 ? (ca / objectif) * 100 : 0;
  const aTraiter = (Number(k.commandesALivrer) || 0) + (Number(k.commandesDisponibles) || 0);
  const dernieres = Array.isArray(data.dernieresLivraisons) ? data.dernieresLivraisons : [];

  return (
    <Screen refreshing={refreshing} onRefresh={refresh} header={header}>
      {fromCache ? (
        <Notice tone="cream" icon="cloud-offline-outline" style={{ marginBottom: 12 }}>
          Instantané hors-ligne : dernières données synchronisées.
        </Notice>
      ) : null}

      <HeroGradient style={{ padding: 18 }}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Txt variant="caption" color={colors.goldLight}>
              Chiffre d’affaires du mois
            </Txt>
            <Txt style={styles.heroValue}>{formatMoney(ca)}</Txt>
            <Txt variant="small" color={colors.goldPale} style={{ marginTop: 2 }}>
              {pluralize(Number(k.nombreLivraisons) || 0, 'livraison')} · {formatMoney(k.commissionsMensuelles || 0)} de commissions
            </Txt>
          </View>
          <View style={styles.heroRank}>
            <Ionicons name="trophy-outline" size={16} color={colors.goldLight} />
            <Txt style={styles.heroRankValue}>{k.rang || '—'}</Txt>
            <Txt variant="small" color={colors.goldPale} style={{ fontSize: 10.5 }}>
              sur {k.nombreDistributeurs || '—'}
            </Txt>
          </View>
        </View>

        <View style={styles.objBlock}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
            <Txt variant="small" color={colors.goldPale}>
              Objectif mensuel
            </Txt>
            <Txt variant="smallMedium" color={colors.cream}>
              {formatMoney(objectif, { decimals: 0 })}
            </Txt>
          </View>
          <ProgressBar
            value={progression}
            track="rgba(255,255,255,0.16)"
            gradient={['#F4E6C2', '#E7C873']}
            height={8}
          />
          <Txt variant="small" color={colors.goldLight} style={{ marginTop: 5, fontSize: 11.5 }}>
            {objectif > 0
              ? `${formatNumber(clampPercent(progression), 1)} % de l’objectif atteint · ${
                  Number(k.resteAObjectif) > 0
                    ? `reste ${formatMoney(k.resteAObjectif, { decimals: 0 })}`
                    : 'objectif atteint'
                }`
              : 'Aucun objectif défini'}
          </Txt>
        </View>
      </HeroGradient>

      <View style={styles.kpiRow}>
        <StatCard
          label="À livrer"
          value={formatNumber(k.commandesALivrer || 0, 0)}
          sub="Commandes en cours"
          icon="bicycle-outline"
          variant={Number(k.commandesALivrer) > 0 ? 'gold' : 'light'}
          onPress={() => navigation.navigate('CourierOrders', { tab: 'active' })}
        />
        <StatCard
          label="À prendre"
          value={formatNumber(k.commandesDisponibles || 0, 0)}
          sub="Dans vos secteurs"
          icon="time-outline"
          onPress={() => navigation.navigate('CourierOrders', { tab: 'available' })}
        />
      </View>
      <View style={styles.kpiRow}>
        <StatCard
          label="Commissions"
          value={formatMoneyCompact(k.commissionsMensuelles || 0)}
          sub={`Cumul : ${formatMoneyCompact(k.commissionTotale || 0)}`}
          icon="cash-outline"
          onPress={() => navigation.navigate('CourierCommissions')}
        />
        <StatCard
          label="Stock embarqué"
          value={formatNumber(k.stockUnites || 0, 0)}
          sub={`Valeur : ${formatMoneyCompact(k.stockValeur || 0)}`}
          icon="cube-outline"
          onPress={() => navigation.navigate('CourierStock')}
        />
      </View>

      <SectionHeader title="Ma tournée" subtitle="Tout gérer depuis le mobile" icon="grid-outline" style={{ marginTop: 20 }} />
      <View style={styles.tiles}>
        <ActionTile
          icon="receipt-outline"
          label="Commandes"
          sublabel={`${pluralize(aTraiter, 'commande')} à traiter`}
          badge={aTraiter || undefined}
          onPress={() => navigation.navigate('CourierOrders', { tab: 'active' })}
        />
        <ActionTile
          icon="map-outline"
          label="Secteurs & clients"
          sublabel={pluralize(Number(k.nombreClients) || 0, 'client')}
          tone="info"
          onPress={() => navigation.navigate('CourierSectors')}
        />
        <ActionTile
          icon="cube-outline"
          label="Mon stock"
          sublabel="Stock du véhicule"
          tone="success"
          onPress={() => navigation.navigate('CourierStock')}
        />
        <ActionTile
          icon="cash-outline"
          label="Commissions"
          sublabel="Objectif & détail"
          tone="gold"
          onPress={() => navigation.navigate('CourierCommissions')}
        />
      </View>

      <SectionHeader
        title="Dernières livraisons"
        subtitle="Reçus numériques"
        icon="checkmark-done-outline"
        actionLabel="Tout voir"
        onAction={() => navigation.navigate('CourierOrders', { tab: 'history' })}
        style={{ marginTop: 22 }}
      />
      {dernieres.length === 0 ? (
        <Card>
          <EmptyState
            compact
            icon="receipt-outline"
            title="Aucune livraison pour l’instant"
            message="Vos livraisons terminées apparaîtront ici."
          />
        </Card>
      ) : (
        dernieres.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            context="distributor"
            onPress={() => navigation.navigate('CourierOrderDetail', { id: order.id })}
          />
        ))
      )}

      <View style={{ height: 20 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  heroValue: {
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 32,
    lineHeight: 38,
    color: colors.cream,
    marginTop: 4,
  },
  heroRank: {
    minWidth: 62,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
  },
  heroRankValue: {
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 24,
    lineHeight: 28,
    color: colors.cream,
    marginTop: 2,
  },
  objBlock: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
  },
  kpiRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
