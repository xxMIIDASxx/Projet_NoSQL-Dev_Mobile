import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import { StatCard } from '../../components/DataDisplay';
import Badge from '../../components/Badge';
import Txt from '../../components/Txt';
import { EmptyState, ErrorState, Loader } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { api, errorMessage } from '../../lib/api';
import { formatDate, formatTimeAgo, ROLES } from '../../lib/format';
import { colors, radius, shadow } from '../../theme';

export default function AdminSyncScreen({ navigation }) {
  const { data, loading, refreshing, error, refresh, reload } = useApi(
    () => api.get('/admin/sync-logs?limit=120').then((res) => res.data),
    [],
  );
  useReloadOnFocus(reload);

  const logs = useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const stats = useMemo(() => {
    const byRole = { CLIENT: 0, DISTRIBUTEUR: 0, ADMIN: 0 };
    logs.forEach((l) => {
      byRole[l.role] = (byRole[l.role] || 0) + 1;
    });
    return { byRole };
  }, [logs]);

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<AppHeader title="Synchronisations" subtitle="Historique de l’instantané hors-ligne" onBack={navigation.goBack} />}
    >
      <View style={styles.kpiRow}>
        <StatCard label="Synchronisations" value={String(logs.length)} sub="Derniers bootstrap" icon="sync-outline" variant="gold" />
        <StatCard
          label="Appareils actifs"
          value={String(new Set(logs.map((l) => l.userId)).size)}
          sub="Comptes synchronisés"
          icon="phone-portrait-outline"
        />
      </View>

      <View style={styles.roleRow}>
        {Object.entries(ROLES).map(([key, meta]) => (
          <Badge key={key} label={`${meta.label} : ${stats.byRole[key] || 0}`} tone={meta.tone} icon={meta.icon} />
        ))}
      </View>

      {loading && !logs.length ? (
        <Loader label="Chargement des synchronisations…" />
      ) : error && !logs.length ? (
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon="sync-outline"
          title="Aucune synchronisation"
          message="Chaque connexion ou rafraîchissement de l’instantané hors-ligne par un utilisateur est journalisé ici (MongoDB)."
        />
      ) : (
        <>
          <Txt variant="h3" style={{ marginTop: 18, marginBottom: 9 }}>
            Dernières synchronisations
          </Txt>
          {logs.map((log, index) => {
            const statsEntries = Object.entries(log.stats || {});
            return (
              <View key={log.id || index} style={styles.card}>
                <View style={styles.head}>
                  <View style={styles.iconWrap}>
                    <Ionicons name="cloud-done-outline" size={18} color={colors.burgundy} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Txt variant="title" style={{ fontSize: 14 }}>
                        Utilisateur #{log.userId}
                      </Txt>
                      <Badge label={ROLES[log.role]?.label || log.role} tone={ROLES[log.role]?.tone || 'neutral'} size="sm" />
                    </View>
                    <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, marginTop: 2 }}>
                      {formatDate(log.timestamp, { time: true })} · {formatTimeAgo(log.timestamp)}
                    </Txt>
                  </View>
                  <Badge label={log.statut === 'SUCCESS' ? 'Succès' : log.statut || 'OK'} tone={log.statut === 'SUCCESS' ? 'success' : 'warn'} size="sm" />
                </View>

                <View style={styles.metaRow}>
                  <Ionicons name="git-commit-outline" size={13} color={colors.goldDeep} />
                  <Txt variant="small" color={colors.inkSoft} style={{ fontSize: 12 }}>
                    {String(log.type || 'BOOTSTRAP').replaceAll('_', ' ')}
                  </Txt>
                </View>
                {log.appareil ? (
                  <View style={styles.metaRow}>
                    <Ionicons name="phone-portrait-outline" size={13} color={colors.goldDeep} />
                    <Txt variant="small" color={colors.inkSoft} style={{ flex: 1, fontSize: 12 }} numberOfLines={1}>
                      {typeof log.appareil === 'string'
                        ? log.appareil
                        : [log.appareil.plateforme || log.appareil.platform, log.appareil.modele || log.appareil.model, log.appareil.version].filter(Boolean).join(' · ') || JSON.stringify(log.appareil)}
                    </Txt>
                  </View>
                ) : null}

                {statsEntries.length ? (
                  <View style={styles.statsRow}>
                    {statsEntries.map(([key, value]) => (
                      <View key={key} style={styles.statChip}>
                        <Txt variant="small" color={colors.muted} style={{ fontSize: 10.5, textTransform: 'capitalize' }}>
                          {key}
                        </Txt>
                        <Txt variant="smallMedium" color={colors.ink} style={{ fontFamily: 'DMSans_700Bold', fontSize: 12 }}>
                          {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                        </Txt>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
          <View style={{ height: 16 }} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: 10 },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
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
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F7E3E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 9 },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.cream,
  },
});
