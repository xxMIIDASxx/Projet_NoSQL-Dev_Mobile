import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import Input from '../../components/Input';
import { Button } from '../../components/Button';
import { ChipsRow } from '../../components/Controls';
import { Card } from '../../components/Card';
import { ConfirmModal } from '../../components/Dialogs';
import Avatar from '../../components/Avatar';
import Badge from '../../components/Badge';
import Txt from '../../components/Txt';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage } from '../../lib/api';
import {
  ROLES,
  TOURNEE_STATUS,
  formatDate,
  formatMoney,
  normalizeText,
} from '../../lib/format';
import { colors, radius, shadow } from '../../theme';

export default function AdminTeamScreen({ navigation }) {
  const { user: me, snapshot } = useAuth();
  const toast = useToast();
  const [roleTab, setRoleTab] = useState('ALL');
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, refreshing, error, fromCache, refresh, reload, setData } = useApi(
    () => api.get('/admin/users').then((res) => res.data),
    [],
    { fallback: async () => snapshot?.utilisateurs || null },
  );
  useReloadOnFocus(reload);

  const users = useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const counts = useMemo(() => {
    const map = { ALL: users.length, CLIENT: 0, DISTRIBUTEUR: 0, ADMIN: 0 };
    users.forEach((u) => {
      map[u.role] = (map[u.role] || 0) + 1;
    });
    return map;
  }, [users]);

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return users.filter((u) => {
      if (roleTab !== 'ALL' && u.role !== roleTab) return false;
      if (!q) return true;
      const hay = `${u.nomComplet} ${u.email} ${u.telephone || ''} ${u.details?.vdrid || ''} ${u.details?.nomCommerce || ''} ${u.id}`;
      return normalizeText(hay).includes(q);
    });
  }, [users, roleTab, search]);

  const toggleStatus = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const res = await api.patch(`/admin/users/${target.userId}/status`, { actif: !target.actif });
      setData((prev) =>
        Array.isArray(prev)
          ? prev.map((u) => (u.userId === target.userId ? { ...u, actif: res.data?.actif ?? !target.actif } : u))
          : prev,
      );
      toast.success(res.message || (target.actif ? 'Compte suspendu.' : 'Compte réactivé.'));
      setTarget(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (u) => {
    navigation.navigate('AdminDistributeurForm', {
      distributeur: {
        vdrid: u.details?.vdrid || u.id,
        userId: u.userId,
        email: u.email,
        nomComplet: u.nomComplet,
        nom: u.details?.nom || '',
        prenom: u.details?.prenom || '',
        telephone: u.telephone || '',
        matriculeVehicule: u.details?.matriculeVehicule || '',
        objectifMensuel: u.details?.objectifMensuel ?? 0,
        plafondCredit: u.details?.plafondCredit ?? 0,
        statutTournee: u.details?.statutTournee || 'DISPONIBLE',
        secteurIds: (u.details?.secteurs || []).map((s) => s.sctId ?? s.secteurId ?? s.id).filter(Boolean),
        actif: u.actif,
      },
    });
  };

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<AppHeader brand title="Équipe" subtitle="Clients, distributeurs & administrateurs" />}
    >
      {fromCache ? (
        <Notice tone="cream" icon="cloud-offline-outline" style={{ marginBottom: 12 }}>
          Instantané hors-ligne : dernières données synchronisées.
        </Notice>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          title="Nouveau distributeur"
          icon="bicycle-outline"
          variant="primary"
          size="sm"
          onPress={() => navigation.navigate('AdminDistributeurForm', {})}
          style={{ flex: 1.25 }}
        />
        <Button
          title="Nouvel admin"
          icon="shield-checkmark-outline"
          variant="soft"
          size="sm"
          onPress={() => navigation.navigate('AdminAccountForm')}
          style={{ flex: 1 }}
        />
      </View>

      <Input
        value={search}
        onChangeText={setSearch}
        placeholder="Nom, email, téléphone, VDRID…"
        icon="search-outline"
        style={{ marginTop: 10 }}
        right={
          search ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityLabel="Effacer la recherche">
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null
        }
      />

      <ChipsRow
        options={[
          { value: 'ALL', label: 'Tous', count: counts.ALL },
          { value: 'CLIENT', label: 'Clients', icon: 'storefront-outline', count: counts.CLIENT },
          { value: 'DISTRIBUTEUR', label: 'Distributeurs', icon: 'bicycle-outline', count: counts.DISTRIBUTEUR },
          { value: 'ADMIN', label: 'Admins', icon: 'shield-checkmark-outline', count: counts.ADMIN },
        ]}
        value={roleTab}
        onChange={setRoleTab}
        style={{ marginTop: 10, marginBottom: 10 }}
      />

      {loading && !users.length ? (
        <Loader label="Chargement des comptes…" />
      ) : error && !users.length ? (
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="Aucun compte"
          message="Aucun utilisateur ne correspond à ce filtre."
          actionLabel={search || roleTab !== 'ALL' ? 'Réinitialiser' : undefined}
          onAction={search || roleTab !== 'ALL' ? () => { setSearch(''); setRoleTab('ALL'); } : undefined}
        />
      ) : (
        <>
          <Txt variant="small" color={colors.muted} style={{ marginBottom: 8 }}>
            {filtered.length} compte{filtered.length > 1 ? 's' : ''}
          </Txt>
          {filtered.map((u) => {
            const role = ROLES[u.role] || ROLES.CLIENT;
            const isDist = u.role === 'DISTRIBUTEUR';
            const isSelf = u.userId === me?.id;
            const tournee = isDist ? TOURNEE_STATUS[u.details?.statutTournee] : null;
            return (
              <View key={`${u.role}-${u.id}`} style={[styles.card, !u.actif && { opacity: 0.82 }]}>
                <View style={styles.head}>
                  <Avatar name={u.nomComplet} size={44} tone={isDist ? 'gold' : u.role === 'ADMIN' ? 'burgundy' : 'cream'} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Txt variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
                        {u.nomComplet}
                      </Txt>
                      {isSelf ? <Badge label="Moi" tone="info" size="sm" /> : null}
                    </View>
                    <Txt variant="small" color={colors.muted} numberOfLines={1} style={{ fontSize: 12 }}>
                      {u.email}
                    </Txt>
                    <View style={styles.badges}>
                      <Badge label={role.label} tone={role.tone} icon={role.icon} size="sm" />
                      <Badge label={u.actif ? 'Actif' : 'Suspendu'} tone={u.actif ? 'success' : 'danger'} size="sm" />
                      {tournee && u.actif ? <Badge label={tournee.label} tone={tournee.tone} size="sm" /> : null}
                    </View>
                  </View>
                </View>

                <View style={styles.details}>
                  {isDist ? (
                    <>
                      <DetailLine icon="barcode-outline" text={`${u.details?.vdrid || '—'}${u.telephone ? ` · ${u.telephone}` : ''}`} />
                      {u.details?.matriculeVehicule ? (
                        <DetailLine icon="car-outline" text={`Véhicule ${u.details.matriculeVehicule}`} />
                      ) : null}
                      <DetailLine
                        icon="flag-outline"
                        text={`Objectif ${formatMoney(u.details?.objectifMensuel || 0, { decimals: 0 })} / mois`}
                      />
                      {u.details?.secteurs?.length ? (
                        <View style={styles.chips}>
                          {u.details.secteurs.map((s) => (
                            <Badge key={s.sctId || s.libelle} label={s.libelle} tone="gold" size="sm" />
                          ))}
                        </View>
                      ) : (
                        <DetailLine icon="map-outline" text="Aucun secteur affecté" />
                      )}
                    </>
                  ) : u.role === 'CLIENT' ? (
                    <>
                      <DetailLine
                        icon="storefront-outline"
                        text={u.details?.nomCommerce || 'Commerce non renseigné'}
                      />
                      <DetailLine
                        icon="navigate-outline"
                        text={
                          u.details?.secteurLibelle
                            ? `${u.details.secteurLibelle}${u.details.ville ? ` · ${u.details.ville}` : ''}`
                            : 'Secteur non défini'
                        }
                      />
                      {u.telephone ? <DetailLine icon="call-outline" text={u.telephone} /> : null}
                    </>
                  ) : (
                    <>
                      <DetailLine icon="layers-outline" text={u.details?.zoneNom ? `Zone ${u.details.zoneNom}` : 'Toutes zones'} />
                      {u.telephone ? <DetailLine icon="call-outline" text={u.telephone} /> : null}
                    </>
                  )}
                  <DetailLine icon="calendar-outline" text={`Créé le ${formatDate(u.dateCreation)}`} />
                </View>

                {!isSelf ? (
                  <View style={styles.actions}>
                    {isDist ? (
                      <Button
                        title="Modifier"
                        icon="create-outline"
                        variant="soft"
                        size="sm"
                        onPress={() => openEdit(u)}
                        style={{ flex: 1 }}
                      />
                    ) : null}
                    <Button
                      title={u.actif ? 'Suspendre' : 'Réactiver'}
                      icon={u.actif ? 'ban-outline' : 'checkmark-circle-outline'}
                      variant={u.actif ? 'dangerSoft' : 'successSoft'}
                      size="sm"
                      onPress={() => setTarget(u)}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </>
      )}

      <ConfirmModal
        visible={Boolean(target)}
        title={target?.actif ? 'Suspendre ce compte ?' : 'Réactiver ce compte ?'}
        message={
          target?.actif
            ? `${target?.nomComplet} ne pourra plus se connecter et ses sessions en cours seront révoquées immédiatement.`
            : `${target?.nomComplet} pourra de nouveau se connecter à l’application.`
        }
        confirmLabel={target?.actif ? 'Suspendre' : 'Réactiver'}
        tone={target?.actif ? 'danger' : 'success'}
        loading={busy}
        onConfirm={toggleStatus}
        onCancel={() => setTarget(null)}
      />
    </Screen>
  );
}

function DetailLine({ icon, text }) {
  return (
    <View style={styles.detailLine}>
      <Ionicons name={icon} size={13} color={colors.muted} />
      <Txt variant="small" color={colors.inkSoft} style={{ flex: 1, fontSize: 12 }}>
        {text}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 13,
    marginBottom: 10,
    ...shadow.soft,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  details: {
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
    gap: 5,
  },
  detailLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 2 },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 11,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
});
