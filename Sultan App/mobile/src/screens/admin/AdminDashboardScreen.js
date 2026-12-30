import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import { HeroGradient, SectionHeader, StatCard, ProgressBar } from '../../components/DataDisplay';
import { HorizontalBars, VerticalBars } from '../../components/BarChart';
import { ActionTile } from '../../components/ListRow';
import { Card } from '../../components/Card';
import Badge from '../../components/Badge';
import Avatar from '../../components/Avatar';
import Txt from '../../components/Txt';
import { Loader, ErrorState, Notice, EmptyState } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { useAuth } from '../../context/AuthContext';
import { api, errorMessage } from '../../lib/api';
import {
  formatMoney,
  formatMoneyCompact,
  formatNumber,
  formatTimeAgo,
  monthLabel,
  monthLabelShort,
  pluralize,
  clampPercent,
} from '../../lib/format';
import { colors, radius } from '../../theme';

export default function AdminDashboardScreen({ navigation }) {
  const { snapshot } = useAuth();
  const { data, loading, refreshing, error, fromCache, refresh, reload } = useApi(
    () => api.get('/admin/dashboard').then((res) => res.data),
    [],
    { fallback: async () => snapshot?.dashboard || null },
  );
  useReloadOnFocus(reload);

  if (loading && !data) {
    return (
      <Screen header={<AppHeader brand title="Pilotage" subtitle="Tableau de bord Sultan Tea" />}>
        <Loader label="Chargement du tableau de bord…" />
      </Screen>
    );
  }
  if (error && !data) {
    return (
      <Screen header={<AppHeader brand title="Pilotage" subtitle="Tableau de bord Sultan Tea" />}>
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      </Screen>
    );
  }
  if (!data) return null;

  const k = data.kpis || {};
  const trend = (data.evolutionMensuelle || []).map((m) => ({
    label: monthLabelShort(m.mois),
    value: m.chiffreAffaires,
  }));
  const topSecteurs = (data.ventesParSecteur || []).slice(0, 6).map((s) => ({
    label: s.secteur,
    value: s.chiffreAffaires,
    sublabel: `${s.ville || '—'} · ${pluralize(s.commandes, 'commande')}`,
  }));
  const topFamilles = (data.ventesParFamille || []).map((f) => ({
    label: f.famille,
    value: f.chiffreAffaires,
    sublabel: `${formatNumber(f.quantite, 0)} unités livrées`,
  }));

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<AppHeader brand title="Pilotage" subtitle={`Activité · ${data.mois || monthLabel(new Date().toISOString().slice(0, 7))}`} />}
    >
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
            <Txt style={styles.heroValue}>{formatMoney(k.caMois || 0)}</Txt>
            <Txt variant="small" color={colors.goldPale} style={{ marginTop: 2 }}>
              Cumul livré : {formatMoney(k.caTotal || 0, { decimals: 0 })}
            </Txt>
          </View>
          <View style={styles.heroIcon}>
            <Ionicons name="trending-up-outline" size={24} color={colors.goldLight} />
          </View>
        </View>

        <View style={styles.objBlock}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
            <Txt variant="small" color={colors.goldPale}>
              Objectif mensuel des distributeurs
            </Txt>
            <Txt variant="smallMedium" color={colors.cream}>
              {formatNumber(k.objectifMensuelTotal || 0, 0)} DH
            </Txt>
          </View>
          <ProgressBar
            value={k.objectifMensuelTotal > 0 ? (k.caMois / k.objectifMensuelTotal) * 100 : 0}
            track="rgba(255,255,255,0.16)"
            gradient={['#F4E6C2', '#E7C873']}
            height={8}
          />
          <Txt variant="small" color={colors.goldLight} style={{ marginTop: 5, fontSize: 11.5 }}>
            {k.objectifMensuelTotal > 0
              ? `${formatNumber(clampPercent((k.caMois / k.objectifMensuelTotal) * 100), 1)} % de l’objectif atteint`
              : 'Aucun objectif défini'}
          </Txt>
        </View>
      </HeroGradient>

      {/* Alertes opérationnelles */}
      <View style={styles.kpiRow}>
        <StatCard
          label="À affecter"
          value={formatNumber(k.commandesEnAttente || 0, 0)}
          sub="Commandes en attente"
          icon="time-outline"
          variant={(k.commandesEnAttente || 0) > 0 ? 'gold' : 'light'}
          onPress={() => navigation.navigate('AdminOrders', { tab: 'EN_ATTENTE' })}
        />
        <StatCard
          label="En tournée"
          value={formatNumber(k.commandesEnLivraison || 0, 0)}
          sub="En cours de livraison"
          icon="bicycle-outline"
          onPress={() => navigation.navigate('AdminOrders', { tab: 'EN_LIVRAISON' })}
        />
      </View>
      <View style={styles.kpiRow}>
        <StatCard
          label="Encaissé"
          value={formatMoneyCompact(k.encaisseTotal || 0)}
          sub={`Reste dû : ${formatMoneyCompact(k.resteAEncaisser || 0)}`}
          icon="wallet-outline"
          onPress={() => navigation.navigate('AdminPayments')}
        />
        <StatCard
          label="Commissions"
          value={formatMoneyCompact(k.commissionsTotal || 0)}
          sub={`Mois : ${formatMoneyCompact(k.commissionsMois || 0)}`}
          icon="cash-outline"
          onPress={() => navigation.navigate('AdminCommissions')}
        />
      </View>

      {/* Actions rapides */}
      <SectionHeader title="Supervision" subtitle="Tout gérer depuis le mobile" icon="grid-outline" style={{ marginTop: 20 }} />
      <View style={styles.tiles}>
        <ActionTile
          icon="receipt-outline"
          label="Commandes"
          sublabel={pluralize(k.commandesTotal || 0, 'commande')}
          badge={(k.commandesEnAttente || 0) + (k.commandesEnLivraison || 0) || undefined}
          onPress={() => navigation.navigate('AdminOrders')}
        />
        <ActionTile
          icon="cash-outline"
          label="Règlements"
          sublabel="Encaissements"
          tone="success"
          onPress={() => navigation.navigate('AdminPayments')}
        />
        <ActionTile
          icon="pricetags-outline"
          label="Commissions"
          sublabel="Grilles & suivi"
          tone="gold"
          onPress={() => navigation.navigate('AdminCommissions')}
        />
        <ActionTile
          icon="map-outline"
          label="Zones & secteurs"
          sublabel="Découpage commercial"
          tone="info"
          onPress={() => navigation.navigate('AdminZones')}
        />
        <ActionTile
          icon="shield-checkmark-outline"
          label="Journal d’audit"
          sublabel="Traçabilité MongoDB"
          tone="purple"
          onPress={() => navigation.navigate('AdminAudit')}
        />
        <ActionTile
          icon="sync-outline"
          label="Synchronisations"
          sublabel="Historique mobile"
          tone="neutral"
          onPress={() => navigation.navigate('AdminSync')}
        />
      </View>

      {/* Évolution */}
      <SectionHeader title="Évolution mensuelle" subtitle="6 derniers mois · CA livré" icon="bar-chart-outline" style={{ marginTop: 22 }} />
      <Card>
        <VerticalBars data={trend} />
      </Card>

      <SectionHeader title="Ventes par secteur" icon="pie-chart-outline" style={{ marginTop: 22 }} />
      <Card>
        <HorizontalBars data={topSecteurs} />
      </Card>

      <SectionHeader title="Ventes par famille de thé" icon="leaf-outline" style={{ marginTop: 22 }} />
      <Card>
        <HorizontalBars data={topFamilles} />
      </Card>

      {/* Classement */}
      <SectionHeader
        title={`Classement distributeurs · ${data.mois || ''}`}
        subtitle="Chiffre d’affaires livré ce mois"
        icon="trophy-outline"
        style={{ marginTop: 22 }}
      />
      <Card style={{ paddingVertical: 6 }}>
        {(data.classementMois || []).length === 0 ? (
          <EmptyState compact icon="trophy-outline" title="Aucune livraison ce mois" message="Le classement apparaîtra dès la première livraison." />
        ) : (
          (data.classementMois || []).map((d, index) => (
            <View key={d.vdrid} style={[styles.rankRow, index === data.classementMois.length - 1 && { borderBottomWidth: 0 }]}>
              <View style={[styles.rankBadge, index === 0 && { backgroundColor: colors.gold, borderColor: colors.gold }]}>
                <Txt style={{ fontFamily: 'DMSans_700Bold', fontSize: 12, color: index === 0 ? colors.burgundyDeep : colors.inkSoft }}>
                  {d.rang}
                </Txt>
              </View>
              <Avatar name={`${d.prenom} ${d.nom}`} size={34} tone="gold" />
              <View style={{ flex: 1 }}>
                <Txt variant="semibold">
                  {d.prenom} {d.nom}
                </Txt>
                <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                  {pluralize(d.livraisons, 'livraison')}
                </Txt>
              </View>
              <Txt variant="semibold" color={colors.burgundy}>
                {formatMoney(d.chiffreAffaires, { decimals: 0 })}
              </Txt>
            </View>
          ))
        )}
      </Card>

      {/* Stock faible */}
      <SectionHeader
        title="Stock entrepôt à surveiller"
        icon="warning-outline"
        actionLabel="Gérer le stock"
        onAction={() => navigation.navigate('AdminStock')}
        style={{ marginTop: 22 }}
      />
      <Card>
        {(data.stockFaible || []).length === 0 ? (
          <Txt variant="small" color={colors.muted}>
            Aucun produit actif.
          </Txt>
        ) : (
          (data.stockFaible || []).map((p, index) => {
            const low = Number(p.stockEntrepot) <= 15;
            return (
              <View key={p.id} style={[styles.stockRow, index === data.stockFaible.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={{ flex: 1 }}>
                  <Txt variant="semibold" numberOfLines={1}>
                    {p.libelle}
                  </Txt>
                  <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                    {p.famille} · {formatMoney(p.prixUnitaire)}
                  </Txt>
                </View>
                <Badge
                  label={`${formatNumber(p.stockEntrepot, 0)} en stock`}
                  tone={low ? 'danger' : p.stockEntrepot <= 40 ? 'warn' : 'success'}
                  size="sm"
                />
              </View>
            );
          })
        )}
      </Card>

      {/* Dernières commandes */}
      <SectionHeader
        title="Dernières commandes"
        icon="receipt-outline"
        actionLabel="Tout voir"
        onAction={() => navigation.navigate('AdminOrders')}
        style={{ marginTop: 22 }}
      />
      {(data.recentes || []).length === 0 ? (
        <Card>
          <Txt variant="small" color={colors.muted}>
            Aucune commande.
          </Txt>
        </Card>
      ) : (
        (data.recentes || []).map((o) => (
          <Pressable
            key={o.id}
            onPress={() => navigation.navigate('OrderDetail', { id: o.id })}
            style={({ pressed }) => [styles.orderRow, pressed && { opacity: 0.8 }]}
          >
            <View style={{ flex: 1 }}>
              <Txt variant="semibold">
                {o.numero} · {o.client?.nomCommerce || o.client?.nomComplet}
              </Txt>
              <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                {formatTimeAgo(o.dateCommande)} · {o.statut === 'EN_ATTENTE' ? 'à affecter' : o.distributeur ? `${o.distributeur.prenom} ${o.distributeur.nom}` : '—'}
              </Txt>
            </View>
            <Txt variant="semibold" color={colors.burgundy}>
              {formatMoney(o.montantTotal, { decimals: 0 })}
            </Txt>
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </Pressable>
        ))
      )}

      {/* Audit récent */}
      <SectionHeader
        title="Activité récente"
        subtitle="Journal d’audit (MongoDB)"
        icon="pulse-outline"
        actionLabel="Journal complet"
        onAction={() => navigation.navigate('AdminAudit')}
        style={{ marginTop: 22 }}
      />
      <Card style={{ paddingVertical: 6 }}>
        {(data.auditsRecents || []).length === 0 ? (
          <Txt variant="small" color={colors.muted} style={{ paddingVertical: 8 }}>
            Aucune activité enregistrée.
          </Txt>
        ) : (
          (data.auditsRecents || []).map((a, index) => (
            <View key={a.id || index} style={[styles.auditRow, index === data.auditsRecents.length - 1 && { borderBottomWidth: 0 }]}>
              <View style={styles.auditDot} />
              <View style={{ flex: 1 }}>
                <Txt variant="smallMedium" color={colors.ink} style={{ fontFamily: 'DMSans_600SemiBold' }}>
                  {String(a.action || '').replaceAll('_', ' ')}
                </Txt>
                <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                  {a.acteur?.email || 'Système'} · {formatTimeAgo(a.timestamp)}
                </Txt>
              </View>
            </View>
          ))
        )}
      </Card>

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
  heroIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  objBlock: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
  },
  kpiRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.creamDark,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  auditRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  auditDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.gold,
    marginTop: 6,
  },
});
