import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Screen, { AppHeader } from '../components/Screen';
import Input from '../components/Input';
import Select from '../components/Select';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { InlineError, Notice } from '../components/Feedback';
import Txt from '../components/Txt';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useApi } from '../hooks/useApi';
import { api, errorMessage } from '../lib/api';
import { colors } from '../theme';

export default function ProfileEditScreen({ navigation }) {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const isClient = user?.role === 'CLIENT';
  const isDist = user?.role === 'DISTRIBUTEUR';

  const [nomComplet, setNomComplet] = useState(user?.nomComplet || '');
  const [telephone, setTelephone] = useState(user?.telephone || '');
  const [nomCommerce, setNomCommerce] = useState(user?.client?.nomCommerce || '');
  const [adresse, setAdresse] = useState(user?.client?.adresse || '');
  const [secteurId, setSecteurId] = useState(user?.client?.secteurId ?? null);
  const [nom, setNom] = useState(user?.distributeur?.nom || '');
  const [prenom, setPrenom] = useState(user?.distributeur?.prenom || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { data: options } = useApi(
    () => (isClient ? api.get('/auth/registration-options').then((res) => res.data) : Promise.resolve(null)),
    [isClient],
    { immediate: isClient },
  );

  const secteurOptions = useMemo(
    () =>
      (options?.secteurs || []).map((s) => ({
        value: s.sctId,
        label: s.libelle,
        sublabel: `${s.zoneNom} · ${s.ville}`,
        icon: 'navigate-outline',
      })),
    [options],
  );

  const submit = async () => {
    setError('');
    const payload = { telephone: telephone.trim() };
    if (isClient) {
      if (nomComplet.trim().length < 2) {
        setError('Le nom complet est obligatoire.');
        return;
      }
      if (nomCommerce.trim().length < 2) {
        setError('Le nom du commerce est obligatoire.');
        return;
      }
      Object.assign(payload, {
        nomComplet: nomComplet.trim(),
        nomCommerce: nomCommerce.trim(),
        adresse: adresse.trim(),
        secteurId: secteurId ?? null,
      });
    } else if (isDist) {
      if (nom.trim().length < 1 || prenom.trim().length < 1) {
        setError('Le nom et le prénom sont obligatoires.');
        return;
      }
      Object.assign(payload, { nom: nom.trim(), prenom: prenom.trim() });
    } else {
      if (nomComplet.trim().length < 2) {
        setError('Le nom complet est obligatoire.');
        return;
      }
      payload.nomComplet = nomComplet.trim();
      if (user?.zoneId) payload.zoneId = undefined;
    }

    setLoading(true);
    try {
      const res = await api.patch('/auth/me', payload);
      await updateUser(res.data);
      toast.success(res.message || 'Profil mis à jour.');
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
      header={<AppHeader title="Modifier mon profil" subtitle="Informations personnelles" onBack={navigation.goBack} />}
      footer={
        <Button
          title="Enregistrer les modifications"
          icon="checkmark-circle-outline"
          size="lg"
          loading={loading}
          onPress={submit}
        />
      }
    >
      <Card style={{ marginTop: 8 }}>
        <Txt variant="h3" style={{ marginBottom: 12 }}>
          Identité
        </Txt>
        {isDist ? (
          <>
            <Input label="Prénom *" value={prenom} onChangeText={setPrenom} icon="person-outline" autoCapitalize="words" />
            <Input
              label="Nom *"
              value={nom}
              onChangeText={setNom}
              icon="person-outline"
              autoCapitalize="words"
              style={{ marginTop: 12 }}
            />
          </>
        ) : (
          <Input
            label="Nom complet *"
            value={nomComplet}
            onChangeText={setNomComplet}
            icon="person-outline"
            autoCapitalize="words"
            placeholder="Votre nom et prénom"
          />
        )}
        <Input
          label="Téléphone"
          value={telephone}
          onChangeText={setTelephone}
          icon="call-outline"
          keyboardType="phone-pad"
          placeholder="06 00 00 00 00"
          style={{ marginTop: 12 }}
        />
        <Notice tone="cream" style={{ marginTop: 12 }}>
          Votre adresse email de connexion ({user?.email}) ne peut pas être modifiée depuis l’application.
        </Notice>
      </Card>

      {isClient ? (
        <Card style={{ marginTop: 14 }}>
          <Txt variant="h3" style={{ marginBottom: 12 }}>
            Commerce & livraison
          </Txt>
          <Input
            label="Nom du commerce *"
            value={nomCommerce}
            onChangeText={setNomCommerce}
            icon="storefront-outline"
            autoCapitalize="words"
            placeholder="Ex. Épicerie Atlas"
          />
          <Input
            label="Adresse de livraison"
            value={adresse}
            onChangeText={setAdresse}
            icon="location-outline"
            multiline
            placeholder="N°, rue, quartier, ville"
            style={{ marginTop: 12 }}
          />
          <Select
            label="Secteur de rattachement"
            value={secteurId}
            options={secteurOptions}
            onChange={setSecteurId}
            placeholder="Choisir mon secteur"
            icon="navigate-outline"
            allowClear
            clearLabel="Aucun secteur"
            sheetTitle="Secteurs desservis"
            hint="Votre commande sera proposée en priorité au distributeur de ce secteur."
            style={{ marginTop: 12 }}
          />
        </Card>
      ) : null}

      {isDist ? (
        <Notice tone="cream" style={{ marginTop: 14 }}>
          Votre véhicule, votre objectif et vos secteurs sont gérés par l’administrateur.
        </Notice>
      ) : null}

      <InlineError message={error} style={{ marginTop: 14 }} />
      <View style={{ height: 12 }} />
    </Screen>
  );
}

// eslint-disable-next-line no-unused-vars
const styles = StyleSheet.create({});
