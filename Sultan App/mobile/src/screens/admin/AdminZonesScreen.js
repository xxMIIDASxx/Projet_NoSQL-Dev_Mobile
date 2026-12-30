import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import Input from '../../components/Input';
import Select from '../../components/Select';
import SheetModal from '../../components/SheetModal';
import { Button, IconButton } from '../../components/Button';
import Badge from '../../components/Badge';
import Txt from '../../components/Txt';
import { EmptyState, ErrorState, InlineError, Loader, Notice } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage } from '../../lib/api';
import { colors, radius, shadow } from '../../theme';

const EMPTY_ZONE = { open: false, mode: 'create', id: null, nom: '' };
const EMPTY_SECTEUR = { open: false, mode: 'create', id: null, libelle: '', ville: '', zoneId: null };

export default function AdminZonesScreen({ navigation }) {
  const { snapshot } = useAuth();
  const toast = useToast();
  const [zoneModal, setZoneModal] = useState(EMPTY_ZONE);
  const [secteurModal, setSecteurModal] = useState(EMPTY_SECTEUR);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const { data, loading, refreshing, error, fromCache, refresh, reload } = useApi(
    () => api.get('/admin/zones').then((res) => res.data),
    [],
    { fallback: async () => snapshot?.zones || null },
  );
  useReloadOnFocus(reload);

  const zones = useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const totals = useMemo(
    () =>
      zones.reduce(
        (acc, z) => {
          acc.secteurs += (z.secteurs || []).length;
          (z.secteurs || []).forEach((s) => {
            acc.clients += s.nombreClients || 0;
            acc.distributeurs += s.nombreDistributeurs || 0;
          });
          return acc;
        },
        { secteurs: 0, clients: 0, distributeurs: 0 },
      ),
    [zones],
  );

  const zoneOptions = useMemo(
    () => zones.map((z) => ({ value: z.id, label: z.nom, sublabel: `${(z.secteurs || []).length} secteur(s)`, icon: 'layers-outline' })),
    [zones],
  );

  const openCreateZone = () => {
    setFormError('');
    setZoneModal({ ...EMPTY_ZONE, open: true });
  };

  const openEditZone = (zone) => {
    setFormError('');
    setZoneModal({ open: true, mode: 'edit', id: zone.id, nom: zone.nom });
  };

  const openCreateSecteur = (zoneId = null) => {
    setFormError('');
    setSecteurModal({ ...EMPTY_SECTEUR, open: true, zoneId: zoneId ?? zones[0]?.id ?? null });
  };

  const openEditSecteur = (s, zoneId) => {
    setFormError('');
    setSecteurModal({ open: true, mode: 'edit', id: s.sctId, libelle: s.libelle, ville: s.ville || '', zoneId: s.zoneId ?? zoneId });
  };

  const saveZone = async () => {
    setFormError('');
    if (zoneModal.nom.trim().length < 2) {
      setFormError('Le nom de la zone est obligatoire (2 caractères minimum).');
      return;
    }
    setSaving(true);
    try {
      const res =
        zoneModal.mode === 'edit'
          ? await api.patch(`/admin/zones/${zoneModal.id}`, { nom: zoneModal.nom.trim() })
          : await api.post('/admin/zones', { nom: zoneModal.nom.trim() });
      toast.success(res.message || 'Zone enregistrée.');
      setZoneModal(EMPTY_ZONE);
      await reload();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const saveSecteur = async () => {
    setFormError('');
    if (secteurModal.libelle.trim().length < 2) {
      setFormError('Le libellé du secteur est obligatoire.');
      return;
    }
    if (secteurModal.ville.trim().length < 2) {
      setFormError('La ville est obligatoire.');
      return;
    }
    if (!secteurModal.zoneId) {
      setFormError('Choisissez la zone de rattachement.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        libelle: secteurModal.libelle.trim(),
        ville: secteurModal.ville.trim(),
        zoneId: secteurModal.zoneId,
      };
      const res =
        secteurModal.mode === 'edit'
          ? await api.patch(`/admin/secteurs/${secteurModal.id}`, payload)
          : await api.post('/admin/secteurs', payload);
      toast.success(res.message || 'Secteur enregistré.');
      setSecteurModal(EMPTY_SECTEUR);
      await reload();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={
        <AppHeader
          title="Zones & secteurs"
          subtitle="Découpage commercial et tournées"
          onBack={navigation.goBack}
          right={
            <IconButton icon="add" variant="primary" size={40} onPress={openCreateZone} accessibilityLabel="Ajouter une zone" />
          }
        />
      }
    >
      {fromCache ? (
        <Notice tone="cream" icon="cloud-offline-outline" style={{ marginBottom: 12 }}>
          Instantané hors-ligne : dernières données synchronisées.
        </Notice>
      ) : null}

      <View style={styles.summary}>
        <SummaryItem icon="layers-outline" label="Zones" value={zones.length} />
        <SummaryItem icon="map-outline" label="Secteurs" value={totals.secteurs} />
        <SummaryItem icon="storefront-outline" label="Clients" value={totals.clients} />
        <SummaryItem icon="bicycle-outline" label="Livreurs" value={totals.distributeurs} />
      </View>

      {loading && !zones.length ? (
        <Loader label="Chargement des zones…" />
      ) : error && !zones.length ? (
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      ) : zones.length === 0 ? (
        <EmptyState
          icon="map-outline"
          title="Aucune zone"
          message="Créez une première zone commerciale puis ajoutez-y des secteurs de livraison."
          actionLabel="Créer une zone"
          onAction={openCreateZone}
        />
      ) : (
        zones.map((zone) => (
          <View key={zone.id} style={styles.zoneCard}>
            <View style={styles.zoneHead}>
              <View style={styles.zoneIcon}>
                <Ionicons name="layers-outline" size={19} color={colors.burgundy} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="h3">{zone.nom}</Txt>
                <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, marginTop: 1 }}>
                  {(zone.secteurs || []).length} secteur{(zone.secteurs || []).length > 1 ? 's' : ''} ·{' '}
                  {(zone.secteurs || []).reduce((sum, s) => sum + (s.nombreClients || 0), 0)} client(s)
                </Txt>
              </View>
              <IconButton icon="create-outline" variant="soft" size={34} iconSize={16} onPress={() => openEditZone(zone)} accessibilityLabel={`Modifier la zone ${zone.nom}`} />
            </View>

            {(zone.secteurs || []).length === 0 ? (
              <Txt variant="small" color={colors.muted} style={{ paddingVertical: 8 }}>
                Aucun secteur dans cette zone.
              </Txt>
            ) : (
              (zone.secteurs || []).map((s, index) => (
                <View key={s.sctId} style={[styles.secteurRow, index === zone.secteurs.length - 1 && { borderBottomWidth: 0 }]}>
                  <View style={{ flex: 1 }}>
                    <Txt variant="semibold" style={{ fontSize: 14 }}>
                      {s.libelle}
                    </Txt>
                    <View style={styles.secteurMeta}>
                      <View style={styles.metaItem}>
                        <Ionicons name="location-outline" size={12} color={colors.muted} />
                        <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                          {s.ville}
                        </Txt>
                      </View>
                      <View style={styles.metaItem}>
                        <Ionicons name="storefront-outline" size={12} color={colors.muted} />
                        <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                          {s.nombreClients ?? 0}
                        </Txt>
                      </View>
                      <View style={styles.metaItem}>
                        <Ionicons name="bicycle-outline" size={12} color={colors.muted} />
                        <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                          {s.nombreDistributeurs ?? 0}
                        </Txt>
                      </View>
                    </View>
                  </View>
                  {s.nombreDistributeurs > 0 ? <Badge label="Couvert" tone="success" size="sm" /> : <Badge label="Non couvert" tone="warn" size="sm" />}
                  <IconButton icon="create-outline" variant="soft" size={32} iconSize={15} onPress={() => openEditSecteur(s, zone.id)} accessibilityLabel={`Modifier le secteur ${s.libelle}`} />
                </View>
              ))
            )}

            <Button
              title="Ajouter un secteur"
              icon="add-circle-outline"
              variant="soft"
              size="sm"
              onPress={() => openCreateSecteur(zone.id)}
              style={{ marginTop: 8 }}
            />
          </View>
        ))
      )}
      <View style={{ height: 20 }} />

      {/* Modale zone */}
      <SheetModal
        visible={zoneModal.open}
        title={zoneModal.mode === 'edit' ? 'Modifier la zone' : 'Nouvelle zone'}
        subtitle="Regroupement de secteurs commerciaux"
        onClose={() => !saving && setZoneModal(EMPTY_ZONE)}
        footer={
          <Button
            title={zoneModal.mode === 'edit' ? 'Enregistrer' : 'Créer la zone'}
            icon="checkmark-circle-outline"
            loading={saving}
            onPress={saveZone}
          />
        }
      >
        <Input
          label="Nom de la zone *"
          value={zoneModal.nom}
          onChangeText={(v) => {
            setZoneModal((prev) => ({ ...prev, nom: v }));
            if (formError) setFormError('');
          }}
          placeholder="Ex. Grand Casablanca"
          icon="layers-outline"
          autoCapitalize="words"
        />
        <InlineError message={formError} style={{ marginTop: 10, marginBottom: 6 }} />
      </SheetModal>

      {/* Modale secteur */}
      <SheetModal
        visible={secteurModal.open}
        title={secteurModal.mode === 'edit' ? 'Modifier le secteur' : 'Nouveau secteur'}
        subtitle="Zone de livraison rattachée à une zone"
        onClose={() => !saving && setSecteurModal(EMPTY_SECTEUR)}
        footer={
          <Button
            title={secteurModal.mode === 'edit' ? 'Enregistrer' : 'Créer le secteur'}
            icon="checkmark-circle-outline"
            loading={saving}
            onPress={saveSecteur}
          />
        }
      >
        <Input
          label="Libellé du secteur *"
          value={secteurModal.libelle}
          onChangeText={(v) => {
            setSecteurModal((prev) => ({ ...prev, libelle: v }));
            if (formError) setFormError('');
          }}
          placeholder="Ex. Maârif"
          icon="map-outline"
          autoCapitalize="words"
        />
        <Input
          label="Ville *"
          value={secteurModal.ville}
          onChangeText={(v) => {
            setSecteurModal((prev) => ({ ...prev, ville: v }));
            if (formError) setFormError('');
          }}
          placeholder="Ex. Casablanca"
          icon="location-outline"
          autoCapitalize="words"
          style={{ marginTop: 12 }}
        />
        <Select
          label="Zone de rattachement *"
          value={secteurModal.zoneId}
          options={zoneOptions}
          onChange={(v) => {
            setSecteurModal((prev) => ({ ...prev, zoneId: v }));
            if (formError) setFormError('');
          }}
          placeholder="Choisir une zone"
          icon="layers-outline"
          sheetTitle="Zones"
          style={{ marginTop: 12 }}
        />
        <InlineError message={formError} style={{ marginTop: 10, marginBottom: 6 }} />
      </SheetModal>
    </Screen>
  );
}

function SummaryItem({ icon, label, value }) {
  return (
    <View style={styles.summaryItem}>
      <Ionicons name={icon} size={15} color={colors.goldDeep} />
      <Txt style={{ fontFamily: 'DMSans_700Bold', fontSize: 15, color: colors.ink }}>{value}</Txt>
      <Txt variant="small" color={colors.muted} style={{ fontSize: 11 }}>
        {label}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  summary: {
    flexDirection: 'row',
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 10,
    marginBottom: 12,
  },
  summaryItem: { flex: 1, alignItems: 'center', gap: 2 },
  zoneCard: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 13,
    marginBottom: 11,
    ...shadow.soft,
  },
  zoneHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  zoneIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#F7E3E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secteurRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  secteurMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 3 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
});
