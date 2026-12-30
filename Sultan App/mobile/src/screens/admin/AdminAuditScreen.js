import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import { ChipsRow } from '../../components/Controls';
import { StatCard } from '../../components/DataDisplay';
import Badge from '../../components/Badge';
import Avatar from '../../components/Avatar';
import Txt from '../../components/Txt';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { api, errorMessage } from '../../lib/api';
import { AUDIT_ACTIONS, formatDate, normalizeText } from '../../lib/format';
import { colors, radius, shadow } from '../../theme';

function actionTone(action = '') {
  if (action.includes('ANNULEE') || action.includes('SUSPENDU') || action.includes('DESACTIVE')) return 'danger';
  if (action.includes('CREE') || action.includes('INSCRIT') || action.includes('AJOUTE')) return 'success';
  if (action.includes('CONNEXION') || action.includes('DECONNEXION')) return 'info';
  if (action.includes('MODIFIE') || action.includes('AFFECTEE') || action.includes('TRANSFERT')) return 'gold';
  if (action.includes('LIVREE') || action.includes('PRISE_EN_CHARGE') || action.includes('REACTIVE')) return 'burgundy';
  return 'neutral';
}

function prettyDetails(details) {
  if (!details) return '';
  if (typeof details === 'string') return details;
  try {
    return JSON.stringify(details);
  } catch {
    return String(details);
  }
}

export default function AdminAuditScreen({ navigation }) {
  const [action, setAction] = useState('ALL');
  const [search, setSearch] = useState('');

  const { data, loading, refreshing, error, fromCache, refresh, reload } = useApi(
    () => api.get('/admin/audit?limit=150').then((res) => res.data),
    [],
  );
  useReloadOnFocus(reload);

  const logs = useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const counts = useMemo(() => {
    const map = {};
    logs.forEach((l) => {
      map[l.action] = (map[l.action] || 0) + 1;
    });
    return map;
  }, [logs]);

  const topActions = useMemo(
    () =>
      Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([value]) => value),
    [counts],
  );

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return logs.filter((l) => {
      if (action !== 'ALL' && l.action !== action) return false;
      if (!q) return true;
      const hay = `${l.action} ${l.acteur?.email || ''} ${l.cible?.type || ''} ${l.cible?.id || ''} ${l.cible?.libelle || ''} ${l.path || ''} ${prettyDetails(l.details)}`;
      return normalizeText(hay).includes(q);
    });
  }, [logs, action, search]);

  const acteurs = useMemo(() => new Set(logs.map((l) => l.acteur?.email).filter(Boolean)).size, [logs]);

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<AppHeader title="Journal d’audit" subtitle="Traçabilité MongoDB" onBack={navigation.goBack} />}
    >
      {fromCache ? (
        <Notice tone="cream" icon="cloud-offline-outline" style={{ marginBottom: 12 }}>
          Données en cache.
        </Notice>
      ) : null}

      <View style={styles.kpiRow}>
        <StatCard label="Événements" value={String(logs.length)} sub="Dernières opérations" icon="pulse-outline" variant="gold" />
        <StatCard label="Acteurs" value={String(acteurs)} sub="Comptes distincts" icon="people-outline" />
      </View>

      <ChipsRow
        options={[
          { value: 'ALL', label: 'Tous', count: logs.length },
          ...topActions.map((a) => ({ value: a, label: a.replaceAll('_', ' '), count: counts[a] })),
        ]}
        value={action}
        onChange={(v) => {
          setAction(v);
          setSearch('');
        }}
        style={{ marginTop: 12, marginBottom: 8 }}
      />

      <Pressable onPress={() => setAction(action === 'ALL' ? topActions[0] || 'ALL' : 'ALL')} style={{ display: 'none' }} />

      {loading && !logs.length ? (
        <Loader label="Chargement du journal…" />
      ) : error && !logs.length ? (
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="shield-checkmark-outline"
          title="Aucun événement"
          message={
            logs.length === 0
              ? 'Les actions sensibles (connexions, commandes, transferts, modifications…) sont journalisées ici.'
              : 'Aucun événement ne correspond à ce filtre.'
          }
          actionLabel={logs.length > 0 ? 'Tout afficher' : undefined}
          onAction={logs.length > 0 ? () => { setAction('ALL'); setSearch(''); } : undefined}
        />
      ) : (
        <>
          <Txt variant="small" color={colors.muted} style={{ marginBottom: 8 }}>
            {filtered.length} événement{filtered.length > 1 ? 's' : ''}
            {action !== 'ALL' ? ` · ${action.replaceAll('_', ' ')}` : ''}
          </Txt>
          {filtered.map((log, index) => {
            const details = prettyDetails(log.details);
            const target =
              log.cible && (log.cible.libelle || log.cible.id || log.cible.type)
                ? `${log.cible.type || 'cible'}${log.cible.id !== undefined ? ` #${log.cible.id}` : ''}${log.cible.libelle ? ` · ${log.cible.libelle}` : ''}`
                : null;
            return (
              <View key={log.id || index} style={styles.card}>
                <View style={styles.head}>
                  <Avatar name={log.acteur?.email || log.acteur?.nomComplet || 'Système'} size={36} tone="cream" />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Badge label={String(log.action || 'ACTION').replaceAll('_', ' ')} tone={actionTone(log.action)} size="sm" />
                      {log.statut && log.statut !== 'SUCCESS' ? (
                        <Badge label={log.statut} tone="danger" size="sm" />
                      ) : null}
                    </View>
                    <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, marginTop: 4 }}>
                      {formatDate(log.timestamp, { time: true })}
                      {log.acteur?.email ? ` · ${log.acteur.email}` : ''}
                      {log.acteur?.role ? ` (${log.acteur.role})` : ''}
                    </Txt>
                  </View>
                </View>
                {target ? (
                  <View style={styles.metaLine}>
                    <Ionicons name="locate-outline" size={13} color={colors.goldDeep} />
                    <Txt variant="small" color={colors.inkSoft} style={{ flex: 1, fontSize: 12 }}>
                      {target}
                    </Txt>
                  </View>
                ) : null}
                {log.path ? (
                  <View style={styles.metaLine}>
                    <Ionicons name="git-network-outline" size={13} color={colors.muted} />
                    <Txt variant="small" color={colors.muted} style={{ flex: 1, fontSize: 11.5 }} numberOfLines={1}>
                      {log.method || 'GET'} {log.path}
                      {log.ip ? ` · ${log.ip}` : ''}
                    </Txt>
                  </View>
                ) : null}
                {details && details !== '{}' ? (
                  <View style={styles.detailsBox}>
                    <Txt variant="small" color={colors.inkSoft} style={{ fontSize: 11.5, lineHeight: 16 }} numberOfLines={4}>
                      {details}
                    </Txt>
                  </View>
                ) : null}
              </View>
            );
          })}
        </>
      )}
      <View style={{ height: 20 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: 10 },
  card: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    marginBottom: 9,
    ...shadow.soft,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7 },
  detailsBox: {
    marginTop: 8,
    paddingVertical: 7,
    paddingHorizontal: 9,
    borderRadius: radius.sm,
    backgroundColor: colors.cream,
  },
});
