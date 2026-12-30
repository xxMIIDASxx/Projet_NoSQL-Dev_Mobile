import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Txt from './Txt';
import Logo from './Logo';
import { IconButton } from './Button';
import { useNetwork } from '../hooks/useNetwork';
import { useAuth } from '../context/AuthContext';
import { colors, MAX_CONTENT, shadow } from '../theme';

/** En-tête applicatif : marque (racines d'onglets) ou retour (écrans empilés). */
export function AppHeader({ title, subtitle, onBack, right, brand = false, style, light = false }) {
  const { user, logout } = useAuth();
  const textColor = light ? colors.cream : colors.ink;
  const subColor = light ? colors.goldPale : colors.muted;
  return (
    <View style={[styles.header, style]}>
      {onBack ? (
        <IconButton
          icon="arrow-back"
          onPress={onBack}
          variant={light ? 'glass' : 'light'}
          size={40}
          accessibilityLabel="Retour"
        />
      ) : brand ? (
        <View style={styles.headerLogo}>
          <Logo size="sm" />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        {title ? (
          <Txt
            numberOfLines={1}
            style={{
              fontFamily: 'PlayfairDisplay_700Bold',
              fontSize: brand ? 25 : 21,
              lineHeight: brand ? 31 : 26,
              color: textColor,
            }}
          >
            {title}
          </Txt>
        ) : null}
        {subtitle ? (
          <Txt variant="small" color={subColor} numberOfLines={1} style={{ marginTop: 1 }}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {right || user ? (
        <View style={styles.headerRight}>
          {right}
          {user ? (
            <IconButton
              icon="log-out-outline"
              onPress={logout}
              variant={light ? 'glass' : 'light'}
              size={40}
              accessibilityLabel="Se déconnecter"
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Bandeau hors-ligne / instantané de secours. */
export function OfflineStrip() {
  const online = useNetwork();
  const { offline, snapshot, user } = useAuth();
  if (online && !offline) return null;
  const hasSnapshot = Boolean(snapshot);
  return (
    <View style={styles.offlineStrip} accessibilityLiveRegion="polite">
      <Ionicons name="cloud-offline-outline" size={15} color={colors.goldLight} />
      <Txt variant="smallMedium" color={colors.goldPale} numberOfLines={1} style={{ flex: 1, fontSize: 11.5 }}>
        {offline && online ? 'Serveur injoignable' : 'Mode hors-ligne'}
        {user
          ? hasSnapshot
            ? ' · données de votre dernier instantané'
            : ' · connexion requise pour synchroniser'
          : ''}
      </Txt>
    </View>
  );
}

/**
 * Conteneur d'écran : SafeArea, largeur maximale centrée, défilement, rafraîchissement,
 * bandeau hors-ligne et pied d'écran fixe optionnel (panier, formulaires).
 */
export function Screen({
  children,
  scroll = true,
  header,
  refreshing = false,
  onRefresh,
  footer,
  contentStyle,
  style,
  keyboard = false,
  bg = colors.cream,
  hideOffline = false,
  edges = ['top', 'left', 'right'],
  padded = true,
}) {
  const insets = useSafeAreaInsets();

  const body = scroll ? (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={[styles.scrollContent, padded && styles.padded, contentStyle]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.burgundy}
            colors={[colors.burgundy]}
            progressBackgroundColor={colors.paper}
          />
        ) : undefined
      }
    >
      {header}
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, padded && styles.padded, contentStyle]}>
      {header}
      {children}
    </View>
  );

  return (
    <SafeAreaView edges={edges} style={[styles.safe, { backgroundColor: bg }, style]}>
      <View style={styles.center}>
        {hideOffline ? null : <OfflineStrip />}
        {keyboard ? (
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            {body}
          </KeyboardAvoidingView>
        ) : (
          body
        )}
        {footer ? (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <View style={styles.footerInner}>{footer}</View>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, width: '100%', maxWidth: MAX_CONTENT + 60, alignSelf: 'center' },
  scrollContent: { paddingBottom: 34, flexGrow: 1 },
  padded: { paddingHorizontal: 20 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingTop: 8,
    paddingBottom: 12,
    minHeight: 58,
  },
  headerLogo: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  offlineStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#3B2A22',
    paddingVertical: 7,
    paddingHorizontal: 20,
  },
  footer: {
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 12,
    paddingHorizontal: 20,
    ...shadow.card,
  },
  footerInner: { width: '100%', maxWidth: MAX_CONTENT, alignSelf: 'center' },
});

export default Screen;
