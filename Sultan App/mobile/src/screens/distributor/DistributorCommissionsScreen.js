import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card } from '../../components/Card';
import { ProgressBar, StatCard } from '../../components/DataDisplay';
import { ErrorState, EmptyState, Loader, Notice } from '../../components/Feedback';
import Screen, { AppHeader } from '../../components/Screen';
import Select from '../../components/Select';
import Txt from '../../components/Txt';
import { useApi } from '../../hooks/useApi';
import { api, errorMessage } from '../../lib/api';
import { currentMonth, formatMoney, formatNumber, lastMonths, monthLabel } from '../../lib/format';
import { colors } from '../../theme';

const MONTH_OPTIONS = lastMonths(12).map((month) => ({
  value: month,
  label: monthLabel(month),
}));

export default function DistributorCommissionsScreen({ navigation }) {
  const [month, setMonth] = useState(currentMonth());
  const { data, loading, refreshing, error, refresh, reload } = useApi(
    () => api.get(`/distributor/commissions?month=${month}`).then((res) => res.data),
    [month],
  );
  const detail = data?.detail || [];

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<AppHeader title="Mes commissions" subtitle="Suivi de vos résultats" onBack={navigation.goBack} />}
    >
      <Select
        label="Période"
        value={month}
        options={MONTH_OPTIONS}
        onChange={setMonth}
        sheetTitle="Choisir le mois"
        icon="calendar-outline"
        style={{ marginTop: 14 }}
      />
      {loading && !data ? <Loader label="Chargement des commissions…" /> : null}
      {error && !data ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        <>
          <View style={styles.stats}>
            <StatCard
              label="Commissions du mois"
              value={formatMoney(data.commissionsMensuelles)}
              icon="cash-outline"
              variant="gold"
            />
            <StatCard
              label="Livraisons"
              value={formatNumber(data.nombreLivraisons, 0)}
              sub="Ce mois"
              icon="checkmark-done-outline"
            />
          </View>
          <Card style={{ marginTop: 12 }}>
            <View style={styles.targetHeading}>
              <View style={{ flex: 1 }}>
                <Txt variant="small" color={colors.muted}>Chiffre d’affaires · {data.mois}</Txt>
                <Txt variant="h2" color={colors.burgundy} style={{ marginTop: 3 }}>
                  {formatMoney(data.chiffreAffairesMois)}
                </Txt>
              </View>
              <Txt variant="smallMedium" color={colors.burgundy}>
                {formatNumber(data.progression, 1)} %
              </Txt>
            </View>
            <ProgressBar value={data.progression} style={{ marginTop: 12 }} />
            <View style={styles.targetFoot}>
              <Txt variant="small" color={colors.muted}>Objectif {formatMoney(data.objectifMensuel)}</Txt>
              <Txt variant="small" color={colors.muted}>
                {formatMoney(data.resteAObjectif)} restant
              </Txt>
            </View>
          </Card>
          <Notice tone="cream" icon="trophy-outline" style={{ marginTop: 12 }}>
            Total des commissions acquises depuis le début : {formatMoney(data.commissionTotale)}.
          </Notice>
          <Txt variant="h3" style={{ marginTop: 20, marginBottom: 9 }}>Détail par produit</Txt>
          {detail.length === 0 ? (
            <EmptyState
              icon="cash-outline"
              title="Aucune commission sur cette période"
              message="Les commissions apparaîtront après vos premières livraisons du mois."
              compact
            />
          ) : (
            detail.map((item) => (
              <Card key={item.articleId} style={styles.product}>
                <View style={{ flex: 1 }}>
                  <Txt variant="semibold" numberOfLines={2}>{item.libelle}</Txt>
                  <Txt variant="small" color={colors.muted} style={{ marginTop: 3 }}>
                    {item.quantiteLivree} unité(s) livrée(s) · {formatMoney(item.montantUnitaire)} / unité
                  </Txt>
                  <Txt variant="small" color={colors.muted} style={{ marginTop: 2 }}>
                    CA : {formatMoney(item.chiffreAffaires)}
                  </Txt>
                </View>
                <View style={styles.commissionValue}>
                  <Txt variant="small" color={colors.muted}>Commission</Txt>
                  <Txt variant="price" color={colors.burgundy}>{formatMoney(item.commission)}</Txt>
                </View>
              </Card>
            ))
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 10, marginTop: 14 },
  targetHeading: { flexDirection: 'row', alignItems: 'center' },
  targetFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  product: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 9 },
  commissionValue: { alignItems: 'flex-end' },
});
