import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Logo from '../../components/Logo';
import Input from '../../components/Input';
import { Button } from '../../components/Button';
import Txt from '../../components/Txt';
import { InlineError, Notice } from '../../components/Feedback';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage, getApiBaseUrl, normalizeBaseUrl, setApiBaseUrl } from '../../lib/api';
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight';
import { colors, gradients, radius, shadow } from '../../theme';

export default function LoginScreen({ navigation }) {
  const { login, sessionMessage, clearSessionMessage, offline } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const formY = useRef(0);
  const keyboardHeight = useKeyboardHeight();
  const keyboardOpen = keyboardHeight > 0;
  // Android (edge-to-edge) : la hauteur d'IME est mesurée au-dessus de la barre système,
  // on ajoute donc insets.bottom pour remonter la barre exactement au-dessus du clavier.
  const keyboardLift = keyboardOpen ? keyboardHeight + (Platform.OS === 'android' ? insets.bottom : 0) : 0;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [serverOpen, setServerOpen] = useState(false);
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());
  const [testing, setTesting] = useState(false);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    return () => clearSessionMessage();
  }, [clearSessionMessage]);

  const submit = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError('Renseignez votre email et votre mot de passe.');
      return;
    }
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // Au focus d'un champ, on amène la carte de connexion en haut de la zone visible
  // (au-dessus de la barre d'adresse du serveur et du clavier).
  const revealForm = () => {
    if (formY.current > 0) {
      scrollRef.current?.scrollTo({ y: Math.max(0, formY.current - 10), animated: true });
    }
  };

  const saveServer = async () => {
    setTesting(true);
    setHealth(null);
    try {
      const normalized = normalizeBaseUrl(serverUrl);
      const result = await api.health(normalized);
      if (result.ok) {
        const saved = await setApiBaseUrl(normalized);
        setServerUrl(saved);
        setHealth({ ok: true, text: 'Serveur joignable — SQL Server, MongoDB et Redis opérationnels.' });
        toast.success('Adresse du serveur enregistrée.');
      } else {
        setHealth({
          ok: false,
          text: result.status === 0 ? 'Serveur injoignable à cette adresse.' : `Le serveur répond avec une erreur (${result.status}).`,
        });
      }
    } catch (err) {
      setHealth({ ok: false, text: errorMessage(err) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <View style={[styles.flex, keyboardLift > 0 && { paddingBottom: keyboardLift }]}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.center}>
            <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
              <View style={styles.ring1} />
              <View style={styles.ring2} />
              <View style={styles.ring3} />
              <Logo size="xl" style={{ marginTop: 14 }} />
              <Txt style={styles.brand} align="center">
                Sultan Tea
              </Txt>
              <View style={styles.brandRule}>
                <View style={styles.brandLine} />
                <Ionicons name="diamond" size={9} color={colors.gold} />
                <View style={styles.brandLine} />
              </View>
              <Txt variant="small" color={colors.goldPale} align="center" style={styles.tagline}>
                L’art du thé, de la route à la tasse.
              </Txt>
            </LinearGradient>

            <View
              style={styles.formCard}
              onLayout={(e) => {
                formY.current = e.nativeEvent.layout.y;
              }}
            >
              <Txt variant="h1">Bienvenue</Txt>
              <Txt variant="small" color={colors.inkSoft} style={{ marginTop: 4, marginBottom: 16 }}>
                Connectez-vous pour retrouver votre espace Sultan Tea.
              </Txt>

              {sessionMessage ? (
                <Notice tone="warn" title="Session terminée" style={{ marginBottom: 12 }}>
                  {sessionMessage}
                </Notice>
              ) : null}
              {offline ? (
                <Notice tone="cream" style={{ marginBottom: 12 }}>
                  Le serveur est momentanément injoignable. Vous pouvez tout de même vous connecter si une session
                  est déjà enregistrée sur cet appareil.
                </Notice>
              ) : null}

              <Input
                label="Adresse email"
                value={email}
                onChangeText={(v) => {
                  setEmail(v);
                  if (error) setError('');
                }}
                placeholder="vous@exemple.ma"
                icon="mail-outline"
                keyboardType="email-address"
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                onFocus={revealForm}
              />
              <Input
                label="Mot de passe"
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  if (error) setError('');
                }}
                placeholder="Votre mot de passe"
                icon="lock-closed-outline"
                secureTextEntry
                autoComplete="password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={submit}
                onFocus={revealForm}
                style={{ marginTop: 12 }}
              />

              <InlineError message={error} style={{ marginTop: 12 }} />

              <Button
                title="Se connecter"
                icon="log-in-outline"
                onPress={submit}
                loading={loading}
                size="lg"
                style={{ marginTop: 16 }}
              />

              <Txt variant="small" color={colors.muted} align="center" style={{ marginTop: 14, fontSize: 11.5 }}>
                Votre espace est ouvert selon le rôle associé à votre compte.
              </Txt>
            </View>

            <View style={styles.belowCard}>
              <Txt variant="small" color={colors.inkSoft} align="center">
                Vous êtes un nouveau client ?
              </Txt>
              <Button
                title="Créer mon compte client"
                icon="person-add-outline"
                variant="outline"
                onPress={() => navigation.navigate('Register')}
                style={{ marginTop: 8 }}
              />
              <Txt variant="small" color={colors.muted} align="center" style={{ marginTop: 10, fontSize: 11.5, lineHeight: 16 }}>
                Le compte administrateur est géré par Sultan Tea. Les comptes livreur sont créés par un administrateur.
              </Txt>
            </View>
          </View>
        </ScrollView>

        {/* Barre « Configurer l'adresse du serveur » ancrée en bas : elle remonte
            automatiquement au-dessus du clavier virtuel et de la barre système. */}
        <View style={[styles.serverDock, { paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 10) }]}>
          <View style={styles.dockInner}>
            {serverOpen ? (
              <View style={styles.serverBox}>
                <Input
                  label="URL de l’API"
                  value={serverUrl}
                  onChangeText={setServerUrl}
                  placeholder="http://192.168.1.20:4000/api"
                  icon="link-outline"
                  autoCapitalize="none"
                  hint="Web / iOS : http://localhost:4000/api · Émulateur Android : http://10.0.2.2:4000/api · Appareil physique : http://IP_DU_PC:4000/api"
                />
                <Button
                  title="Tester et enregistrer"
                  icon="pulse-outline"
                  variant="soft"
                  size="sm"
                  loading={testing}
                  onPress={saveServer}
                  style={{ marginTop: 10 }}
                />
                {health ? (
                  <Txt
                    variant="small"
                    color={health.ok ? colors.success : colors.danger}
                    style={{ marginTop: 8 }}
                  >
                    {health.text}
                  </Txt>
                ) : null}
              </View>
            ) : null}

            <Pressable
              onPress={() => setServerOpen((v) => !v)}
              style={({ pressed }) => [styles.serverToggle, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              accessibilityState={{ expanded: serverOpen }}
            >
              <Ionicons name="server-outline" size={15} color={colors.burgundy} />
              <Txt variant="small" color={colors.inkSoft} style={{ fontFamily: 'DMSans_600SemiBold' }}>
                Configurer l’adresse du serveur
              </Txt>
              <Ionicons name={serverOpen ? 'chevron-down' : 'chevron-up'} size={14} color={colors.muted} />
            </Pressable>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream },
  flex: { flex: 1 },
  scrollContent: { paddingBottom: 24 },
  center: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  hero: {
    paddingTop: 18,
    paddingBottom: 66,
    alignItems: 'center',
    borderBottomLeftRadius: 38,
    borderBottomRightRadius: 38,
    overflow: 'hidden',
  },
  ring1: {
    position: 'absolute',
    width: 290,
    height: 290,
    borderRadius: 145,
    borderWidth: 1,
    borderColor: 'rgba(231, 200, 115, 0.22)',
    top: -120,
    alignSelf: 'center',
  },
  ring2: {
    position: 'absolute',
    width: 440,
    height: 440,
    borderRadius: 220,
    borderWidth: 1,
    borderColor: 'rgba(231, 200, 115, 0.13)',
    top: -200,
    alignSelf: 'center',
  },
  ring3: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    borderWidth: 1,
    borderColor: 'rgba(231, 200, 115, 0.14)',
    bottom: -90,
    right: -50,
  },
  brand: {
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 32,
    lineHeight: 38,
    color: colors.cream,
    marginTop: 4,
    letterSpacing: 0.3,
  },
  brandRule: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  brandLine: { width: 34, height: 1, backgroundColor: colors.gold, opacity: 0.8 },
  tagline: { marginTop: 8, letterSpacing: 0.5, fontSize: 13 },
  formCard: {
    backgroundColor: colors.paper,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 20,
    marginTop: -44,
    marginHorizontal: 18,
    ...shadow.float,
  },
  belowCard: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  serverDock: {
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 8,
    paddingHorizontal: 20,
    ...shadow.card,
  },
  dockInner: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingVertical: 9,
  },
  serverBox: {
    marginBottom: 6,
    backgroundColor: colors.cream,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
  },
});
