import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Screen, { AppHeader } from '../../components/Screen';
import Input from '../../components/Input';
import Select from '../../components/Select';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ToggleChip } from '../../components/Controls';
import { InlineError, Loader, Notice } from '../../components/Feedback';
import Txt from '../../components/Txt';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage } from '../../lib/api';
import { num } from '../../lib/format';
import { colors, radius } from '../../theme';

const STATUTS = [
  { value: 'DISPONIBLE', label: 'Disponible', icon: 'checkmark-circle-outline' },
  { value: 'EN_TOURNEE', label: 'En tournée', icon: 'bicycle-outline' },
  { value: 'INDISPONIBLE', label: 'Indisponible', icon: 'pause-circle-outline' },
];

export default function AdminDistributeurFormScreen({ navigation, route }) {
  const existing = route.params?.distributeur || null;
  const editing = Boolean(existing?.vdrid);
  const toast = useToast();

  const [email, setEmail] = useState(existing?.email || '');
  const [password, setPassword] = useState('');
  const [prenom, setPrenom] = useState(existing?.prenom || '');
  const [nom, setNom] = useState(existing?.nom || '');
  const [telephone, setTelephone] = useState(existing?.telephone || '');
  const [matricule, setMatricule] = useState(existing?.matriculeVehicule || '');
  const [objectif, setObjectif] = useState(existing ? String(existing.objectifMensuel ?? 0) : '15000');
  const [plafond, setPlafond] = useState(existing ? String(existing.plafondCredit ?? 0) : '5000');
  const [statutTournee, setStatutTournee] = useState(existing?.statutTournee || 'DISPONIBLE');
  const [secteurIds, setSecteurIds] = useState(existing?.secteurIds || []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { data: zones, loading: zonesLoading, error: zonesError, reload: reloadZones } = useApi(
    () => api.get('/admin/zones').then((res) => res.data),
    [],
  );

  const secteurs = useMemo(() => {
    const list = [];
    (zones || []).forEach((z) => {
      (z.secteurs || []).forEach((s) => {
        list.push({ ...s, zoneNom: z.nom });
      });
    });
    return list;
  }, [zones]);

  const toggleSecteur = (id) => {
    setSecteurIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    if (error) setError('');
  };

  const submit = async () => {
    setError('');
    if (!editing && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Une adresse email valide est obligatoire.');
      return;
    }
    if (!editing && password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (prenom.trim().length < 2 || nom.trim().length < 2) {
      setError('Le prénom et le nom sont obligatoires (2 caractères minimum).');
      return;
    }
    if (!secteurIds.length) {
      setError('Sélectionnez au moins un secteur pour ce distributeur.');
      return;
    }
    const objectifValue = num(objectif || '0');
    const plafondValue = num(plafond || '0');
    if (!Number.isFinite(objectifValue) || objectifValue < 0) {
      setError('L’objectif mensuel doit être un montant positif.');
      return;
    }
    if (!Number.isFinite(plafondValue) || plafondValue < 0) {
      setError('Le plafond de crédit doit être un montant positif.');
      return;
    }

    const common = {
      nom: nom.trim(),
      prenom: prenom.trim(),
      telephone: telephone.trim(),
      matriculeVehicule: matricule.trim(),
      objectifMensuel: objectifValue,
      plafondCredit: plafondValue,
      secteurIds,
    };

    setLoading(true);
    try {
      const res = editing
        ? await api.patch(`/admin/distributeurs/${existing.vdrid}`, { ...common, statutTournee })
        : await api.post('/admin/distributeurs', { ...common, email: email.trim(), password });
      toast.success(res.message || 'Compte distributeur enregistré.');
      navigation.goBack();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen
      keyboard
      header={
        <AppHeader
          title={editing ? 'Modifier le distributeur' : 'Nouveau distributeur'}
          subtitle={editing ? `${existing.vdrid} · ${existing.email}` : 'Compte créé par l’administrateur'}
          onBack={navigation.goBack}
        />
      }
      footer={
        <Button
          title={editing ? 'Enregistrer les modifications' : 'Créer le compte distributeur'}
          icon="checkmark-circle-outline"
          size="lg"
          loading={loading}
          onPress={submit}
        />
      }
    >
      <Card style={{ marginTop: 8 }}>
        <Txt variant="h3" style={{ marginBottom: 12 }}>
          Identité & accès
        </Txt>
        {!editing ? (
          <>
            <Input
              label="Email de connexion *"
              value={email}
              onChangeText={setEmail}
              placeholder="prenom@sultantea.ma"
              icon="mail-outline"
              keyboardType="email-address"
            />
            <Input
              label="Mot de passe temporaire *"
              value={password}
              onChangeText={setPassword}
              placeholder="8 caractères minimum"
              icon="lock-closed-outline"
              secureTextEntry
              hint="Le distributeur pourra utiliser ce mot de passe dès sa première connexion."
              style={{ marginTop: 12 }}
            />
          </>
        ) : (
          <Notice tone="cream" style={{ marginBottom: 12 }}>
            Compte : {existing.email} · identifiant {existing.vdrid}. L’email et le mot de passe ne sont pas modifiables ici.
          </Notice>
        )}
        <View style={styles.row}>
          <Input label="Prénom *" value={prenom} onChangeText={setPrenom} icon="person-outline" autoCapitalize="words" style={{ flex: 1 }} />
          <Input label="Nom *" value={nom} onChangeText={setNom} icon="person-outline" autoCapitalize="words" style={{ flex: 1 }} />
        </View>
        <Input
          label="Téléphone"
          value={telephone}
          onChangeText={setTelephone}
          placeholder="06 00 00 00 00"
          icon="call-outline"
          keyboardType="phone-pad"
          style={{ marginTop: 12 }}
        />
        <Input
          label="Matricule véhicule"
          value={matricule}
          onChangeText={setMatricule}
          placeholder="Ex. 12345-A-6"
          icon="car-outline"
          autoCapitalize="characters"
          style={{ marginTop: 12 }}
        />
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Txt variant="h3" style={{ marginBottom: 12 }}>
          Objectifs & crédit
        </Txt>
        <View style={styles.row}>
          <Input
            label="Objectif mensuel (DH)"
            value={objectif}
            onChangeText={setObjectif}
            keyboardType="decimal-pad"
            icon="flag-outline"
            style={{ flex: 1 }}
          />
          <Input
            label="Plafond de crédit (DH)"
            value={plafond}
            onChangeText={setPlafond}
            keyboardType="decimal-pad"
            icon="card-outline"
            style={{ flex: 1 }}
          />
        </View>
        {editing ? (
          <>
            <Txt variant="label" style={{ marginTop: 14, marginBottom: 6 }}>
              Statut de tournée
            </Txt>
            <View style={{ gap: 7 }}>
              {STATUTS.map((s) => (
                <ToggleChip
                  key={s.value}
                  icon={s.icon}
                  label={s.label}
                  selected={statutTournee === s.value}
                  onPress={() => setStatutTournee(s.value)}
                />
              ))}
            </View>
          </>
        ) : null}
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Txt variant="h3">Secteurs affectés *</Txt>
        <Txt variant="small" color={colors.muted} style={{ marginTop: 2, marginBottom: 10 }}>
          Le distributeur verra les commandes en attente et les clients de ces secteurs.
        </Txt>
        {zonesLoading && !zones?.length ? (
          <Loader label="Chargement des secteurs…" labelStyle={{}} />
        ) : zonesError && !zones?.length ? (
          <Notice tone="danger" title="Secteurs indisponibles">
            {errorMessage(zonesError)}
          </Notice>
        ) : (
          (zones || []).map((zone) => (
            <View key={zone.id} style={{ marginBottom: 12 }}>
              <Txt variant="caption" color={colors.goldDeep} style={{ marginBottom: 6 }}>
                {zone.nom}
              </Txt>
              <View style={styles.sectorGrid}>
                {(zone.secteurs || []).map((s) => (
                  <ToggleChip
                    key={s.sctId}
                    label={s.libelle}
                    sublabel={`${s.ville} · ${s.nombreClients ?? 0} client(s)`}
                    selected={secteurIds.includes(s.sctId)}
                    onPress={() => toggleSecteur(s.sctId)}
                    style={{ flexGrow: 0, flexBasis: '48%' }}
                  />
                ))}
                {(zone.secteurs || []).length === 0 ? (
                  <Txt variant="small" color={colors.muted}>
                    Aucun secteur dans cette zone.
                  </Txt>
                ) : null}
              </View>
            </View>
          ))
        )}
        {secteurs.length === 0 && !zonesLoading ? (
          <Button title="Réessayer" icon="refresh" variant="soft" size="sm" onPress={reloadZones} />
        ) : null}
      </Card>

      <InlineError message={error} style={{ marginTop: 14 }} />
      <View style={{ height: 14 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 12 },
  sectorGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
