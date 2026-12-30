import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../components/Screen';
import { HeroGradient } from '../components/DataDisplay';
import { Card, Divider } from '../components/Card';
import { MenuRow } from '../components/ListRow';
import Badge from '../components/Badge';
import Avatar from '../components/Avatar';
import { Button } from '../components/Button';
import { ConfirmModal } from '../components/Dialogs';
import { Notice } from '../components/Feedback';
import Txt from '../components/Txt';
import { useAuth } from '../context/AuthContext';
import { getApiBaseUrl } from '../lib/api';
import { ROLES, TOURNEE_STATUS, formatMoney, formatNumber } from '../lib/format';
import { colors, radius } from '../theme';

export default function ProfileScreen({ navigation }) {
  const { user, logout, snapshot } = useAuth();
  const [confirmLogout, setConfirmLogout] = useState(false);
  if (!user) return null;

  const role = ROLES[user.role] || ROLES.CLIENT;
  const client = user.client;
  const dist = user.distributeur;
  const tournee = TOURNEE_STATUS[dist?.statutTournee] || null;

  return (
    <Screen
      refreshing={false}
      header={<AppHeader brand title="Mon profil" subtitle="Compte & préférences" />}
    >
      <HeroGradient style={styles.hero}>
        <View style={styles.heroTop}>
          <Avatar name={user.nomComplet} size={64} tone="gold" />
          <View style={{ flex: 1 }}>
            <Txt variant="h2" color={colors.cream} numberOfLines={2}>
              {user.nomComplet}
            </Txt>
            <Txt variant="small" color={colors.goldPale} numberOfLines={1} style={{ marginTop: 3 }}>
              {user.email}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              <Badge label={role.label} tone="dark" icon={role.icon} size="sm" />
              {user.telephone ? <Badge label={user.telephone} tone="dark" icon="call-outline" size="sm" /> : null}
            </View>
          </View>
        </View>
        {client?.nomCommerce ? (
          <View style={styles.heroStore}>
            <Ionicons name="storefront-outline" size={15} color={colors.goldLight} />
            <Txt variant="smallMedium" color={colors.cream} style={{ flex: 1 }}>
              {client.nomCommerce}
            </Txt>
          </View>
        ) : null}
        {dist ? (
          <View style={styles.heroStore}>
            <Ionicons name="bicycle-outline" size={15} color={colors.goldLight} />
            <Txt variant="smallMedium" color={colors.cream} style={{ flex: 1 }}>
              {dist.vdrid}
              {dist.matriculeVehicule ? ` · Véhicule ${dist.matriculeVehicule}` : ''}
            </Txt>
            {tournee ? <Badge label={tournee.label} tone={tournee.tone} size="sm" /> : null}
          </View>
        ) : null}
      </HeroGradient>

      {user.role === 'CLIENT' ? (
        <Card style={{ marginTop: 14 }}>
          <Txt variant="h3" style={{ marginBottom: 6 }}>
            Coordonnées de livraison
          </Txt>
          <InfoRow icon="storefront-outline" label="Commerce" value={client?.nomCommerce || '—'} />
          <InfoRow icon="location-outline" label="Adresse" value={client?.adresse || 'Non renseignée'} />
          <InfoRow
            icon="navigate-outline"
            label="Secteur"
            value={
              client?.secteurLibelle
                ? `${client.secteurLibelle}${client.ville ? ` · ${client.ville}` : ''}`
                : 'Non défini'
            }
            tone={client?.secteurLibelle ? undefined : colors.warn}
          />
          {!client?.adresse || !client?.secteurLibelle ? (
            <Notice tone="gold" style={{ marginTop: 10 }}>
              Complétez votre adresse et votre secteur pour accélérer la prise en charge de vos commandes.
            </Notice>
          ) : null}
        </Card>
      ) : null}

      {user.role === 'DISTRIBUTEUR' && dist ? (
        <Card style={{ marginTop: 14 }}>
          <Txt variant="h3" style={{ marginBottom: 6 }}>
            Activité
          </Txt>
          <InfoRow icon="flag-outline" label="Objectif mensuel" value={formatMoney(dist.objectifMensuel || 0, { decimals: 0 })} />
          <InfoRow icon="map-outline" label="Secteurs couverts" value={`${formatNumber(user.secteurs?.length || 0, 0)} secteur(s)`} />
          {user.secteurs?.length ? (
            <View style={styles.chips}>
              {user.secteurs.map((s) => (
                <Badge key={s.sctId || s.libelle} label={s.libelle} tone="gold" size="sm" />
              ))}
            </View>
          ) : null}
        </Card>
      ) : null}

      {user.role === 'ADMIN' ? (
        <Card style={{ marginTop: 14 }}>
          <Txt variant="h3" style={{ marginBottom: 6 }}>
            Périmètre d’administration
          </Txt>
          <InfoRow icon="shield-checkmark-outline" label="Rôle" value="Accès complet (mobile)" />
          <InfoRow icon="layers-outline" label="Données synchronisées" value={snapshot ? 'Oui' : 'En attente'} />
        </Card>
      ) : null}

      <Txt variant="caption" color={colors.goldDeep} style={styles.menuTitle}>
        Mon compte
      </Txt>
      <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        <MenuRow
          icon="create-outline"
          label="Modifier mes informations"
          description="Nom, téléphone, adresse, secteur…"
          onPress={() => navigation.navigate('ProfileEdit')}
        />
        {user.role === 'CLIENT' ? (
          <>
            <Divider />
            <MenuRow
              icon="receipt-outline"
              label="Mes commandes & reçus"
              description="Historique numérique, sans papier"
              tone="gold"
              onPress={() => navigation.navigate('Main', { screen: 'ClientOrders' })}
            />
            <Divider />
            <MenuRow
              icon="bag-handle-outline"
              label="Mon panier"
              description="Reprendre ma sélection"
              tone="info"
              onPress={() => navigation.navigate('Main', { screen: 'ClientCart' })}
            />
          </>
        ) : null}
        {user.role === 'DISTRIBUTEUR' ? (
          <>
            <Divider />
            <MenuRow
              icon="bicycle-outline"
              label="Ma tournée"
              description="Tableau de bord, commandes et commissions"
              tone="gold"
              onPress={() => navigation.navigate('CourierHome')}
            />
          </>
        ) : null}
      </Card>

      <Txt variant="caption" color={colors.goldDeep} style={styles.menuTitle}>
        Application
      </Txt>
      <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        <MenuRow
          icon="server-outline"
          label="Serveur connecté"
          description={getApiBaseUrl()}
          tone="neutral"
          showChevron={false}
        />
        <Divider />
        <MenuRow
          icon="phone-portrait-outline"
          label="Version"
          description="Sultan Tea 1.0.0 · React Native / Expo"
          tone="neutral"
          showChevron={false}
        />
      </Card>

      <View style={{ marginTop: 18 }}>
        <Button
          title="Se déconnecter"
          icon="log-out-outline"
          variant="dangerSoft"
          onPress={() => setConfirmLogout(true)}
        />
      </View>

      <Txt variant="small" color={colors.muted} align="center" style={{ marginTop: 16, fontSize: 11.5 }}>
        Sultan Tea · L’art du thé, de la route à la tasse.
      </Txt>

      <ConfirmModal
        visible={confirmLogout}
        title="Se déconnecter ?"
        message="Votre panier et vos préférences restent enregistrés sur cet appareil."
        confirmLabel="Déconnexion"
        tone="danger"
        icon="log-out-outline"
        onConfirm={() => {
          setConfirmLogout(false);
          logout();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </Screen>
  );
}

function InfoRow({ icon, label, value, tone }) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>
        <Ionicons name={icon} size={16} color={colors.goldDeep} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
          {label}
        </Txt>
        <Txt variant="bodyMedium" color={tone || colors.ink} style={{ marginTop: 1 }}>
          {value}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 18 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  heroStore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: radius.sm,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 10,
  },
  menuTitle: { marginTop: 18, marginBottom: 8, marginLeft: 2 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  infoIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.goldPale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
});
