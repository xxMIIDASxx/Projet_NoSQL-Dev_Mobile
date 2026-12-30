import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Screen, { AppHeader } from '../../components/Screen';
import Input from '../../components/Input';
import Select from '../../components/Select';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { InlineError, Notice } from '../../components/Feedback';
import Txt from '../../components/Txt';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage } from '../../lib/api';
import { colors } from '../../theme';

export default function AdminAccountFormScreen({ navigation }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nomComplet, setNomComplet] = useState('');
  const [telephone, setTelephone] = useState('');
  const [zoneId, setZoneId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { data: zones } = useApi(() => api.get('/admin/zones').then((res) => res.data), []);

  const zoneOptions = useMemo(
    () => (zones || []).map((z) => ({ value: z.id, label: z.nom, sublabel: `${(z.secteurs || []).length} secteur(s)`, icon: 'layers-outline' })),
    [zones],
  );

  const submit = async () => {
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Une adresse email valide est obligatoire.');
      return;
    }
    if (password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (nomComplet.trim().length < 2) {
      setError('Le nom complet est obligatoire.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/admin/admins', {
        email: email.trim(),
        password,
        nomComplet: nomComplet.trim(),
        telephone: telephone.trim(),
        zoneId: zoneId ?? null,
      });
      toast.success(res.message || 'Compte administrateur créé.');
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
      header={<AppHeader title="Nouvel administrateur" subtitle="Accès complet à la plateforme" onBack={navigation.goBack} />}
      footer={
        <Button
          title="Créer le compte administrateur"
          icon="shield-checkmark-outline"
          size="lg"
          loading={loading}
          onPress={submit}
        />
      }
    >
      <Notice tone="gold" icon="shield-checkmark-outline" title="Droits étendus" style={{ marginTop: 8, marginBottom: 14 }}>
        Un administrateur peut gérer le catalogue, les prix, les utilisateurs, les zones, les transferts de stock,
        les commandes, les commissions et consulter le journal d’audit. Créez ces comptes avec parcimonie.
      </Notice>

      <Card>
        <Txt variant="h3" style={{ marginBottom: 12 }}>
          Identité
        </Txt>
        <Input
          label="Nom complet *"
          value={nomComplet}
          onChangeText={setNomComplet}
          placeholder="Ex. Salma El Idrissi"
          icon="person-outline"
          autoCapitalize="words"
        />
        <Input
          label="Téléphone"
          value={telephone}
          onChangeText={setTelephone}
          placeholder="06 00 00 00 00"
          icon="call-outline"
          keyboardType="phone-pad"
          style={{ marginTop: 12 }}
        />
        <Select
          label="Zone de supervision (optionnel)"
          value={zoneId}
          options={zoneOptions}
          onChange={setZoneId}
          placeholder="Toutes les zones"
          icon="layers-outline"
          allowClear
          clearLabel="Toutes les zones"
          sheetTitle="Zones"
          style={{ marginTop: 12 }}
        />
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Txt variant="h3" style={{ marginBottom: 12 }}>
          Connexion
        </Txt>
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
          hint="Communiquez-le de façon sécurisée au nouvel administrateur."
          style={{ marginTop: 12 }}
        />
      </Card>

      <InlineError message={error} style={{ marginTop: 14 }} />
      <View style={{ height: 14 }} />
    </Screen>
  );
}

// eslint-disable-next-line no-unused-vars
const styles = StyleSheet.create({});
