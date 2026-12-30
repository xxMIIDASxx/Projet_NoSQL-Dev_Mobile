import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Input from '../../components/Input';
import Select from '../../components/Select';
import { Button } from '../../components/Button';
import { Divider } from '../../components/Card';
import Txt from '../../components/Txt';
import { InlineError, Notice } from '../../components/Feedback';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { colors, radius, shadow } from '../../theme';

export default function RegisterScreen({ navigation }) {
  const { register } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const options = useApi(() => api.get('/auth/registration-options', { auth: false }).then((r) => r.data), []);

  const [form, setForm] = useState({
    nomComplet: '',
    email: '',
    telephone: '',
    nomCommerce: '',
    adresse: '',
    secteurId: null,
  });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError('');
  };

  const secteurs = options.data?.secteurs || [];
  const secteurOptions = useMemo(
    () =>
      secteurs.map((s) => ({
        value: s.sctId,
        label: `${s.ville} · ${s.libelle}`,
        sublabel: s.zoneNom ? `Zone ${s.zoneNom}` : undefined,
        icon: 'location-outline',
      })),
    [secteurs],
  );

  const submit = async () => {
    setError('');
    if (form.nomComplet.trim().length < 2) {
      setError('Indiquez votre nom complet.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Adresse email invalide.');
      return;
    }
    if (password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (password !== confirm) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    const payload = {
      email: form.email.trim(),
      password,
      nomComplet: form.nomComplet.trim(),
      telephone: form.telephone.trim() || undefined,
      nomCommerce: form.nomCommerce.trim() || undefined,
      adresse: form.adresse.trim() || undefined,
      secteurId: form.secteurId || undefined,
    };
    setLoading(true);
    try {
      const user = await register(payload);
      toast.success(`Bienvenue ${user.nomComplet.split(' ')[0]} ! Votre compte client est créé.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 18 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.center}>
            <View style={styles.top}>
              <View style={styles.stepPill}>
                <Ionicons name="storefront-outline" size={13} color={colors.goldDeep} />
                <Txt variant="caption" color={colors.goldDeep} style={{ letterSpacing: 0.8 }}>
                  Espace client
                </Txt>
              </View>
              <Txt variant="h1" style={{ marginTop: 12 }}>
                Créer mon compte
              </Txt>
              <Txt variant="small" color={colors.inkSoft} style={{ marginTop: 6, lineHeight: 19 }}>
                Commandez vos thés Sultan Tea, suivez vos livraisons et retrouvez vos reçus numériques à tout
                moment. Seuls les clients peuvent créer leur compte ici. Les livreurs sont créés par un administrateur.
              </Txt>
            </View>

            <View style={styles.card}>
              <Txt variant="caption" color={colors.burgundy} style={{ marginBottom: 10 }}>
                Identité
              </Txt>
              <Input
                label="Nom complet *"
                value={form.nomComplet}
                onChangeText={set('nomComplet')}
                placeholder="Ex. Salma Idrissi"
                icon="person-outline"
                autoCapitalize="words"
                autoComplete="name"
              />
              <Input
                label="Adresse email *"
                value={form.email}
                onChangeText={set('email')}
                placeholder="vous@exemple.ma"
                icon="mail-outline"
                keyboardType="email-address"
                autoComplete="email"
                style={{ marginTop: 12 }}
              />
              <Input
                label="Téléphone"
                value={form.telephone}
                onChangeText={set('telephone')}
                placeholder="+212 6 00 00 00 00"
                icon="call-outline"
                keyboardType="phone-pad"
                autoComplete="tel"
                style={{ marginTop: 12 }}
              />

              <Divider label="Point de vente" style={{ marginVertical: 16 }} />

              <Input
                label="Nom du commerce"
                value={form.nomCommerce}
                onChangeText={set('nomCommerce')}
                placeholder="Ex. Épicerie Atlas"
                icon="business-outline"
                autoCapitalize="words"
              />
              <Input
                label="Adresse de livraison"
                value={form.adresse}
                onChangeText={set('adresse')}
                placeholder="Rue, quartier, ville"
                icon="location-outline"
                multiline
                style={{ marginTop: 12 }}
                hint="Vous pourrez la modifier à chaque commande."
              />
              <Select
                label="Secteur de livraison"
                value={form.secteurId}
                options={secteurOptions}
                onChange={set('secteurId')}
                placeholder={options.loading ? 'Chargement des secteurs…' : 'Choisir mon secteur'}
                icon="map-outline"
                allowClear
                clearLabel="Je choisirai plus tard"
                sheetTitle="Secteur de livraison"
                hint={options.error ? 'Secteurs indisponibles — vous pourrez les choisir plus tard.' : undefined}
                style={{ marginTop: 12 }}
              />

              <Divider label="Sécurité" style={{ marginVertical: 16 }} />

              <Input
                label="Mot de passe *"
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  if (error) setError('');
                }}
                placeholder="8 caractères minimum"
                icon="lock-closed-outline"
                secureTextEntry
                autoComplete="new-password"
                hint="Au moins 8 caractères."
              />
              <Input
                label="Confirmer le mot de passe *"
                value={confirm}
                onChangeText={(v) => {
                  setConfirm(v);
                  if (error) setError('');
                }}
                placeholder="Ressaisir le mot de passe"
                icon="shield-checkmark-outline"
                secureTextEntry
                autoComplete="new-password"
                onSubmitEditing={submit}
                style={{ marginTop: 12 }}
              />

              <InlineError message={error} style={{ marginTop: 12 }} />
              {options.data && secteurs.length === 0 ? (
                <Notice tone="warn" style={{ marginTop: 12 }}>
                  Aucun secteur n’est disponible pour le moment. Vous pourrez compléter votre adresse plus tard.
                </Notice>
              ) : null}

              <Button
                title="Créer mon compte"
                icon="person-add-outline"
                size="lg"
                loading={loading}
                onPress={submit}
                style={{ marginTop: 16 }}
              />
              <Button
                title="J’ai déjà un compte"
                variant="ghost"
                onPress={() => navigation.goBack()}
                style={{ marginTop: 6 }}
              />
            </View>

            <Txt variant="small" color={colors.muted} align="center" style={styles.legal}>
              En créant votre compte, vous rejoignez la plateforme de vente et de distribution de thé Sultan Tea.
            </Txt>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream },
  center: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 10 },
  top: { paddingHorizontal: 4, paddingBottom: 16 },
  stepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: colors.goldPale,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#E8D29A',
  },
  card: {
    backgroundColor: colors.paper,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 20,
    ...shadow.card,
  },
  legal: { marginTop: 14, paddingHorizontal: 12, fontSize: 11.5, lineHeight: 16 },
});
