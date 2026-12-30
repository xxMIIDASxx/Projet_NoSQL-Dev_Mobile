import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import Input from '../../components/Input';
import { StatCard } from '../../components/DataDisplay';
import { ChipsRow } from '../../components/Controls';
import Badge from '../../components/Badge';
import Avatar from '../../components/Avatar';
import Txt from '../../components/Txt';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { api, errorMessage } from '../../lib/api';
import { PAYMENT_MODES, formatDate, formatMoney, formatMoneyCompact, paymentModeLabel, normalizeText, pluralize } from '../../lib/format';
import { colors, radius, shadow } from '../../theme';

const MODE_META = {
  ESPECES: { icon: 'cash-outline', tone: 'success' },
  CARTE: { icon: 'card-outline', tone: 'info' },
  VIREMENT: { icon: 'swap-horizontal-outline', tone: 'purple' },
  CHEQUE: { icon: 'document-text-outline', tone: 'gold' },
};

// Seuls les modes actifs sont proposés au filtrage (la carte est « Bientôt »).
const ACTIVE_PAYMENT_MODES = PAYMENT_MODES.filter((m) => !m.disabled);

export default function AdminPaymentsScreen({ navigation }) {
  const [mode, setMode] = useState('ALL');
  const [search, setSearch] = useState('');

  const { data, loading, refreshing, error, refresh, reload } = useApi(
    () => api.get('/admin/reglements?limit=120').then((res) => res.data),
    [],
  );
  useReloadOnFocus(reload);

  const reglements = useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const totals = useMemo(
    () =>
      reglements.reduce(
        (acc, r) => {
          acc.paye += Number(r.montantPaye) || 0;
          acc.reste += Number(r.resteAPayer) || 0;
          acc.parMode[r.modePaiement] = (acc.parMode[r.modePaiement] || 0) + (Number(r.montantPaye) || 0);
          return acc;
        },
        { paye: 0, reste: 0, parMode: {} },
      ),
    [reglements],
  );

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return reglements.filter((r) => {
      if (mode !== 'ALL' && r.modePaiement !== mode) return false;
      if (!q) return true;
      return normalizeText(`${r.numeroCommande} ${r.client || ''} ${r.distributeur || ''}`).includes(q);
    });
  }, [reglements, mode, search]);

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<AppHeader title="Règlements" subtitle="Encaissements & restes dus" onBack={navigation.goBack} />}
    >
      <View style={styles.kpiRow}>
        <StatCard
          label="Total encaissé"
          value={formatMoneyCompact(totals.paye)}
          sub={pluralize(reglements.length, 'règlement')}
          icon="wallet-outline"
          variant="gold"
        />
        <StatCard
          label="Reste à encaisser"
          value={formatMoneyCompact(totals.reste)}
          sub="Sur les commandes livrées"
          icon="alert-circle-outline"
        />
      </View>

      <View style={styles.modeSummary}>
        {PAYMENT_MODES.map((m) => (
          <View key={m.value} style={[styles.modeBox, m.disabled && { opacity: 0.75 }]}>
            <Ionicons name={m.icon} size={14} color={m.disabled ? colors.muted : colors.goldDeep} />
            <Txt variant="small" color={colors.muted} style={{ fontSize: 11, flexShrink: 1 }} numberOfLines={1}>
              {m.label}
            </Txt>
            {m.disabled ? (
              <Txt variant="smallMedium" color={colors.burgundy} style={{ fontFamily: 'DMSans_700Bold', fontSize: 11 }}>
                {m.soonLabel}
              </Txt>
            ) : (
              <Txt variant="smallMedium" color={colors.ink} style={{ fontFamily: 'DMSans_700Bold', fontSize: 11.5 }}>
                {formatMoney(totals.parMode[m.value] || 0, { decimals: 0 })}
              </Txt>
            )}
          </View>
        ))}
      </View>

      <Input
        value={search}
        onChangeText={setSearch}
        placeholder="N° commande, client, distributeur…"
        icon="search-outline"
        style={{ marginTop: 12 }}
      />
      <ChipsRow
        options={[
          { value: 'ALL', label: 'Tous', count: reglements.length },
          ...ACTIVE_PAYMENT_MODES.map((m) => ({
            value: m.value,
            label: m.label,
            icon: m.icon,
            count: reglements.filter((r) => r.modePaiement === m.value).length,
          })),
        ]}
        value={mode}
        onChange={setMode}
        style={{ marginTop: 10, marginBottom: 10 }}
      />

      {loading && !reglements.length ? (
        <Loader label="Chargement des règlements…" />
      ) : error && !reglements.length ? (
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="wallet-outline"
          title="Aucun règlement"
          message={
            reglements.length === 0
              ? 'Les encaissements enregistrés par les distributeurs apparaîtront ici.'
              : 'Aucun règlement ne correspond à ce filtre.'
          }
          actionLabel={reglements.length > 0 ? 'Tout afficher' : undefined}
          onAction={reglements.length > 0 ? () => { setMode('ALL'); setSearch(''); } : undefined}
        />
      ) : (
        filtered.map((r) => {
          const meta = MODE_META[r.modePaiement] || { icon: 'cash-outline', tone: 'neutral' };
          const partial = Number(r.resteAPayer) > 0.005;
          return (
            <Pressable
              key={r.id}
              onPress={() => navigation.navigate('OrderDetail', { id: r.cmdId })}
              accessibilityRole="button"
              accessibilityLabel={`Règlement ${r.numeroCommande}, ${formatMoney(r.montantPaye)}`}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
            >
              <View style={[styles.modeIcon, { backgroundColor: colors.cream }]}>
                <Ionicons name={meta.icon} size={19} color={colors.burgundy} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Txt variant="title" style={{ fontSize: 14.5, flexShrink: 1 }} numberOfLines={1}>
                    {r.numeroCommande}
                  </Txt>
                  <Badge label={paymentModeLabel(r.modePaiement)} tone={meta.tone} size="sm" />
                </View>
                <Txt variant="small" color={colors.muted} numberOfLines={1} style={{ fontSize: 12, marginTop: 2 }}>
                  {r.client || 'Client'}
                  {r.distributeur ? ` · ${r.distributeur}` : ''}
                </Txt>
                <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, marginTop: 1 }}>
                  {formatDate(r.dateReglement, { time: true })}
                </Txt>
                <View style={styles.amounts}>
                  <Txt variant="price" style={{ fontSize: 17 }}>
                    {formatMoney(r.montantPaye)}
                  </Txt>
                  {partial ? (
                    <Badge label={`Reste ${formatMoney(r.resteAPayer, { decimals: 0 })}`} tone="warn" size="sm" />
                  ) : (
                    <Badge label="Soldé" tone="success" size="sm" />
                  )}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          );
        })
      )}
      <View style={{ height: 16 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: 10 },
  modeSummary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  modeBox: {
    flexGrow: 1,
    flexBasis: '47%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    marginBottom: 9,
    ...shadow.soft,
  },
  modeIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amounts: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5, flexWrap: 'wrap' },
});
