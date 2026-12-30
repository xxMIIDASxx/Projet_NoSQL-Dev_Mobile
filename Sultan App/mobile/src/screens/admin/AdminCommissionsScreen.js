import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import Select from '../../components/Select';
import { StatCard, ProgressBar } from '../../components/DataDisplay';
import Badge from '../../components/Badge';
import Avatar from '../../components/Avatar';
import Txt from '../../components/Txt';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { api, errorMessage } from '../../lib/api';
import {
  clampPercent,
  currentMonth,
  formatMoney,
  formatMoneyCompact,
  formatNumber,
  monthLabel,
  monthOptions,
} from '../../lib/format';
import { colors, radius, shadow } from '../../theme';

export default function AdminCommissionsScreen({ navigation }) {
  const [month, setMonth] = useState(currentMonth());

  const { data, loading, refreshing, error, refresh, reload } = useApi(
    () => api.get(`/admin/commissions?month=${month}`).then((res) => res.data),
    [month],
  );
  const { data: board } = useApi(
    () => api.get(`/admin/leaderboard?period=${month}`).then((res) => res.data),
    [month],
  );
  useReloadOnFocus(reload);

  const synthese = useMemo(() => (Array.isArray(data?.synthese) ? data.synthese : []), [data]);
  const totals = useMemo(
    () =>
      synthese.reduce(
        (acc, d) => {
          acc.ca += Number(d.chiffreAffaires) || 0;
          acc.commission += Number(d.commission) || 0;
          acc.objectif += Number(d.objectifMensuel) || 0;
          acc.livraisons += Number(d.livraisons) || 0;
          return acc;
        },
        { ca: 0, commission: 0, objectif: 0, livraisons: 0 },
      ),
    [synthese],
  );

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<AppHeader title="Commissions" subtitle="Rémunération des distributeurs" onBack={navigation.goBack} />}
    >
      <Select
        label="Période"
        value={month}
        options={monthOptions(12)}
        onChange={setMonth}
        icon="calendar-outline"
        sheetTitle="Choisir un mois"
      />

      <View style={styles.kpiRow}>
        <StatCard label="CA livré" value={formatMoneyCompact(totals.ca)} sub={monthLabel(month)} icon="trending-up-outline" variant="gold" />
        <StatCard label="Commissions" value={formatMoneyCompact(totals.commission)} sub="Montant dû aux livreurs" icon="cash-outline" />
      </View>
      <View style={[styles.kpiRow, { marginTop: 10 }]}>
        <StatCard label="Objectifs cumulés" value={formatMoneyCompact(totals.objectif)} sub="Mois sélectionné" icon="flag-outline" />
        <StatCard label="Livraisons" value={formatNumber(totals.livraisons, 0)} sub="Commandes livrées" icon="bicycle-outline" />
      </View>

      {loading && !data ? (
        <Loader label="Chargement des commissions…" />
      ) : error && !data ? (
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      ) : (
        <>
          <Txt variant="h3" style={styles.sectionTitle}>
            Détail par distributeur
          </Txt>
          {synthese.length === 0 ? (
            <EmptyState
              icon="cash-outline"
              title="Aucune livraison sur ce mois"
              message="Les commissions sont calculées sur les quantités réellement livrées. Choisissez un autre mois ou enregistrez une livraison."
            />
          ) : (
            synthese.map((d) => {
              const progress = d.objectifMensuel > 0 ? (d.chiffreAffaires / d.objectifMensuel) * 100 : 0;
              return (
                <Pressable
                  key={d.vdrid}
                  onPress={() =>
                    navigation.navigate('AdminCommissionEditor', {
                      vdrid: d.vdrid,
                      nom: `${d.prenom} ${d.nom}`,
                      month,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Grille de commissions de ${d.prenom} ${d.nom}`}
                  style={({ pressed }) => [styles.card, pressed && { opacity: 0.88 }]}
                >
                  <View style={styles.cardHead}>
                    <Avatar name={`${d.prenom} ${d.nom}`} size={42} tone="gold" />
                    <View style={{ flex: 1 }}>
                      <Txt variant="title">
                        {d.prenom} {d.nom}
                      </Txt>
                      <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                        {d.vdrid} · {d.livraisons} livraison{d.livraisons > 1 ? 's' : ''}
                      </Txt>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Txt variant="caption" color={colors.goldDeep}>
                        Commission
                      </Txt>
                      <Txt variant="price" style={{ fontSize: 18 }}>
                        {formatMoney(d.commission, { decimals: 0 })}
                      </Txt>
                    </View>
                  </View>

                  <View style={styles.progressRow}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                        CA : {formatMoney(d.chiffreAffaires, { decimals: 0 })}
                      </Txt>
                      <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                        Objectif : {formatMoney(d.objectifMensuel, { decimals: 0 })}
                      </Txt>
                    </View>
                    <ProgressBar value={progress} gradient={['#C8A038', '#690811']} />
                    <View style={styles.cardFoot}>
                      <Badge
                        label={`${formatNumber(clampPercent(progress), 1)} % de l’objectif`}
                        tone={progress >= 100 ? 'success' : progress >= 60 ? 'gold' : 'warn'}
                        size="sm"
                      />
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        <Txt variant="smallMedium" color={colors.burgundy} style={{ fontSize: 12 }}>
                          Modifier la grille
                        </Txt>
                        <Ionicons name="chevron-forward" size={14} color={colors.burgundy} />
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            })
          )}

          <View style={styles.boardHead}>
            <Txt variant="h3">Classement de la période</Txt>
            {board?.source ? (
              <Badge
                label={board.source === 'redis' ? 'Cache Redis' : 'Calcul SQL'}
                tone={board.source === 'redis' ? 'success' : 'neutral'}
                icon={board.source === 'redis' ? 'flash-outline' : 'server-outline'}
                size="sm"
              />
            ) : null}
          </View>
          {(board?.classement || []).length === 0 ? (
            <Notice tone="cream" style={{ marginTop: 8 }}>
              Aucun classement disponible pour cette période.
            </Notice>
          ) : (
            (board?.classement || []).map((row, index) => (
              <View key={row.vdrid} style={styles.rankRow}>
                <View style={[styles.rankBadge, index === 0 && { backgroundColor: colors.gold, borderColor: colors.gold }]}>
                  <Txt style={{ fontFamily: 'DMSans_700Bold', fontSize: 12, color: colors.inkSoft }}>{row.rang}</Txt>
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="semibold">
                    {row.prenom} {row.nom}
                  </Txt>
                  <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                    {row.vdrid}
                    {row.matriculeVehicule ? ` · ${row.matriculeVehicule}` : ''}
                  </Txt>
                </View>
                <Txt variant="semibold" color={colors.burgundy}>
                  {formatMoney(row.chiffreAffaires, { decimals: 0 })}
                </Txt>
              </View>
            ))
          )}

          <Notice tone="cream" icon="information-circle-outline" style={{ marginTop: 14, marginBottom: 18 }}>
            Les commissions sont un montant fixe en DH par unité livrée, propre à chaque distributeur et à chaque thé.
            Modifiez la grille d’un distributeur pour ajuster sa rémunération.
          </Notice>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  sectionTitle: { marginTop: 20, marginBottom: 10 },
  card: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 13,
    marginBottom: 10,
    ...shadow.soft,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressRow: { marginTop: 11, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  boardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 4 },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 8,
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
});
