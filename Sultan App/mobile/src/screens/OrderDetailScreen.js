import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../components/Screen';
import Badge from '../components/Badge';
import { Button } from '../components/Button';
import { Card, Divider } from '../components/Card';
import { ConfirmModal } from '../components/Dialogs';
import { ErrorState, Loader, Notice } from '../components/Feedback';
import { KeyValue } from '../components/DataDisplay';
import { SectionHeader } from '../components/DataDisplay';
import Select from '../components/Select';
import Avatar from '../components/Avatar';
import Txt from '../components/Txt';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, errorMessage } from '../lib/api';
import {
  ORDER_STATUS,
  PAYMENT_STATUS,
  formatDate,
  formatDateLong,
  formatMoney,
  paymentModeLabel,
} from '../lib/format';
import { colors, radius, shadow } from '../theme';

export default function OrderDetailScreen({ navigation, route }) {
  const orderId = route.params?.id;
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [distributeurId, setDistributeurId] = useState(null);

  const { data: order, loading, error, reload } = useApi(
    () => api.get(`/orders/${orderId}`).then((res) => res.data),
    [orderId],
  );

  const { data: distributeurs } = useApi(
    () => (isAdmin ? api.get('/admin/users?role=DISTRIBUTEUR').then((res) => res.data) : Promise.resolve([])),
    [isAdmin],
    { immediate: isAdmin },
  );

  const distributorOptions = useMemo(
    () =>
      (Array.isArray(distributeurs) ? distributeurs : [])
        .filter((d) => d.actif)
        .map((d) => ({
          value: d.details?.vdrid || d.id,
          label: `${d.nomComplet} · ${d.details?.vdrid || ''}`,
          sublabel: d.details?.secteurs?.map((s) => s.libelle).join(', ') || d.email,
          icon: 'bicycle-outline',
        })),
    [distributeurs],
  );

  if (!order) {
    return (
      <Screen header={<AppHeader title="Commande" subtitle="Reçu numérique" onBack={navigation.goBack} />}>
        {loading ? <Loader label="Chargement de la commande…" /> : <ErrorState message={errorMessage(error)} onRetry={reload} />}
      </Screen>
    );
  }

  const status = ORDER_STATUS[order.statut] || ORDER_STATUS.EN_ATTENTE;
  const pay = PAYMENT_STATUS[order.statutPaiement] || PAYMENT_STATUS.NON_APPLICABLE;
  const isClient = user?.role === 'CLIENT';
  const canCancel = ['EN_ATTENTE', 'EN_LIVRAISON'].includes(order.statut);
  const canAssign = isAdmin && order.statut === 'EN_ATTENTE' && !order.distributeur;
  const lines = order.lignes || [];
  const reglements = order.reglements || [];

  const runAction = async (fn, successMessage) => {
    setBusy(true);
    setActionError('');
    try {
      const res = await fn();
      await reload();
      toast.success(res?.message || successMessage);
      return true;
    } catch (err) {
      const message = errorMessage(err);
      setActionError(message);
      toast.error(message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const assign = () => {
    if (!distributeurId) {
      setActionError('Choisissez un distributeur à affecter.');
      return;
    }
    runAction(
      () => api.patch(`/admin/orders/${order.id}/assign`, { distributeurId }),
      'Commande affectée au distributeur.',
    );
  };

  const cancel = async () => {
    const ok = await runAction(() => api.post(`/orders/${order.id}/cancel`, {}), 'Commande annulée.');
    if (ok) setConfirmCancel(false);
  };

  return (
    <Screen
      bg={colors.cream}
      header={
        <AppHeader
          title={isClient ? 'Reçu numérique' : 'Détail de commande'}
          subtitle={order.numero}
          onBack={navigation.goBack}
        />
      }
    >
      {/* Bandeau reçu façon billet */}
      <View style={styles.receiptCard}>
        <View style={styles.receiptTop}>
          <View style={{ flex: 1 }}>
            <Txt variant="caption" color={colors.goldDeep}>
              Sultan Tea · Reçu numérique
            </Txt>
            <Txt variant="h2" color={colors.burgundy} style={{ marginTop: 3 }}>
              {order.numero}
            </Txt>
            <Txt variant="small" color={colors.muted} style={{ marginTop: 2 }}>
              {formatDateLong(order.dateCommande, { time: true })}
            </Txt>
          </View>
          <View style={styles.receiptBadge}>
            <Ionicons name="receipt-outline" size={22} color={colors.goldDeep} />
          </View>
        </View>
        <View style={styles.badgesRow}>
          <Badge label={status.label} tone={status.tone} icon={status.icon} />
          {order.statut === 'LIVREE' || order.statut === 'EN_LIVRAISON' ? (
            <Badge label={pay.label} tone={pay.tone} />
          ) : null}
          {order.modeSource === 'APP_CLIENT' ? <Badge label="Application" tone="neutral" icon="phone-portrait-outline" /> : null}
        </View>
        <View style={styles.perforation}>
          {Array.from({ length: 22 }, (_, i) => (
            <View key={i} style={styles.perfDot} />
          ))}
        </View>
        <View style={styles.receiptAmountRow}>
          <View style={{ flex: 1 }}>
            <Txt variant="caption" color={colors.muted}>
              Montant de la commande
            </Txt>
            <Txt variant="priceLarge" style={{ marginTop: 2 }}>
              {formatMoney(order.montantTotal)}
            </Txt>
          </View>
          {order.statut === 'LIVREE' ? (
            <View style={{ alignItems: 'flex-end' }}>
              <Txt variant="caption" color={order.resteAPayer > 0.005 ? colors.warn : colors.success}>
                {order.resteAPayer > 0.005 ? 'Reste à payer' : 'Soldé'}
              </Txt>
              <Txt
                variant="price"
                color={order.resteAPayer > 0.005 ? colors.warn : colors.success}
                style={{ marginTop: 4 }}
              >
                {formatMoney(order.resteAPayer || 0)}
              </Txt>
            </View>
          ) : null}
        </View>
      </View>

      {order.statut === 'ANNULEE' ? (
        <Notice tone="danger" icon="close-circle-outline" title="Commande annulée" style={{ marginTop: 14 }}>
          Cette commande a été annulée et le stock a été restitué.
        </Notice>
      ) : null}

      {/* Suivi */}
      {order.statut !== 'ANNULEE' ? (
        <Card style={{ marginTop: 14 }}>
          <Txt variant="h3" style={{ marginBottom: 12 }}>
            Suivi de la commande
          </Txt>
          <TrackingStep
            icon="checkmark-circle"
            title="Commande confirmée"
            sub={formatDate(order.dateCommande, { time: true })}
            done
          />
          <TrackingStep
            icon="bicycle-outline"
            title={order.distributeur ? `Prise en charge · ${order.distributeur.prenom} ${order.distributeur.nom}` : 'En attente d’un distributeur'}
            sub={
              order.distributeur
                ? order.distributeur.matriculeVehicule
                  ? `Véhicule ${order.distributeur.matriculeVehicule}`
                  : 'Votre commande est en tournée'
                : 'Elle sera proposée au distributeur de votre secteur'
            }
            done={Boolean(order.distributeur)}
            active={!order.distributeur}
          />
          <TrackingStep
            icon="bag-check-outline"
            title={order.statut === 'LIVREE' ? 'Livrée' : 'Livraison'}
            sub={
              order.statut === 'LIVREE'
                ? formatDate(order.dateLivraison, { time: true })
                : 'Paiement à la remise de vos thés'
            }
            done={order.statut === 'LIVREE'}
            last
          />
        </Card>
      ) : null}

      {/* Livraison */}
      <Card style={{ marginTop: 14 }}>
        <Txt variant="h3" style={{ marginBottom: 8 }}>
          Livraison
        </Txt>
        {isAdmin ? (
          <KeyValue label="Client" value={order.client?.nomCommerce || order.client?.nomComplet || '—'} />
        ) : null}
        {isAdmin && order.client?.telephone ? (
          <KeyValue label="Téléphone" value={order.client.telephone} icon="call-outline" />
        ) : null}
        {order.adresseLivraison ? (
          <KeyValue label="Adresse" value={order.adresseLivraison} icon="location-outline" valueStyle={{ flex: 1 }} />
        ) : null}
        {order.client?.secteurLibelle ? (
          <KeyValue
            label="Secteur"
            value={`${order.client.secteurLibelle}${order.client.ville ? ` · ${order.client.ville}` : ''}`}
          />
        ) : null}
        {order.distributeur ? (
          <View style={styles.distRow}>
            <Avatar name={`${order.distributeur.prenom} ${order.distributeur.nom}`} size={34} tone="gold" />
            <View style={{ flex: 1 }}>
              <Txt variant="small" color={colors.muted}>
                Distribué par
              </Txt>
              <Txt variant="semibold">
                {order.distributeur.prenom} {order.distributeur.nom}
              </Txt>
            </View>
            {order.distributeur.matriculeVehicule ? (
              <Badge label={order.distributeur.matriculeVehicule} tone="gold" size="sm" />
            ) : null}
          </View>
        ) : null}
        {order.note ? (
          <View style={styles.noteBox}>
            <Ionicons name="chatbubble-ellipses-outline" size={14} color={colors.inkSoft} />
            <Txt variant="small" color={colors.inkSoft} style={{ flex: 1, fontStyle: 'italic' }}>
              {order.note}
            </Txt>
          </View>
        ) : null}
      </Card>

      {/* Articles */}
      <Card style={{ marginTop: 14 }}>
        <Txt variant="h3" style={{ marginBottom: 8 }}>
          Articles ({lines.length})
        </Txt>
        {lines.map((line, index) => {
          const partial = line.quantiteLivree > 0 && line.quantiteLivree < line.quantiteCommandee;
          return (
            <View key={line.ligneId || index} style={styles.line}>
              <View style={styles.qtyBox}>
                <Txt style={styles.qtyText}>{line.quantiteCommandee}</Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="semibold" numberOfLines={2} style={{ lineHeight: 19 }}>
                  {line.libelle}
                </Txt>
                <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, marginTop: 2 }}>
                  {formatMoney(line.prixUnitaire)} l’unité
                  {order.statut === 'LIVREE'
                    ? ` · livré : ${line.quantiteLivree}/${line.quantiteCommandee}`
                    : ''}
                </Txt>
                {partial ? (
                  <Badge label="Livraison partielle" tone="warn" size="sm" style={{ marginTop: 5 }} />
                ) : null}
              </View>
              <Txt variant="semibold" color={colors.burgundy} style={{ fontSize: 13.5 }}>
                {formatMoney(
                  order.statut === 'LIVREE' ? line.totalLivre ?? line.totalCommande : line.totalCommande,
                  { decimals: 2 },
                )}
              </Txt>
            </View>
          );
        })}
        <Divider style={{ marginVertical: 10 }} />
        <KeyValue label="Total commandé" value={formatMoney(order.montantTotal)} strong />
        {order.statut === 'LIVREE' ? (
          <>
            {Number(order.montantLivre) !== Number(order.montantTotal) ? (
              <KeyValue label="Total livré" value={formatMoney(order.montantLivre || 0)} />
            ) : null}
            <KeyValue label="Total encaissé" value={formatMoney(order.totalPaye || 0)} tone="success" />
            <KeyValue
              label="Reste à payer"
              value={formatMoney(order.resteAPayer || 0)}
              tone={order.resteAPayer > 0.005 ? 'warn' : 'success'}
              strong
            />
          </>
        ) : null}
      </Card>

      {/* Règlements */}
      {reglements.length > 0 ? (
        <>
          <SectionHeader
            title="Règlements"
            subtitle="Traçabilité des encaissements"
            icon="wallet-outline"
            style={{ marginTop: 20 }}
          />
          <Card>
            {reglements.map((r, index) => (
              <View key={r.id || index} style={[styles.regRow, index === reglements.length - 1 && { marginBottom: 0 }]}>
                <View style={styles.regIcon}>
                  <Ionicons name="cash-outline" size={16} color={colors.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="semibold">
                    {paymentModeLabel(r.modePaiement)} · {formatMoney(r.montantPaye)}
                  </Txt>
                  <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                    {formatDate(r.dateReglement, { time: true })} · reste {formatMoney(r.resteAPayer)}
                  </Txt>
                </View>
                <Badge
                  label={Number(r.resteAPayer) > 0.005 ? 'Partiel' : 'Soldé'}
                  tone={Number(r.resteAPayer) > 0.005 ? 'warn' : 'success'}
                  size="sm"
                />
              </View>
            ))}
          </Card>
        </>
      ) : order.statut === 'LIVREE' ? (
        <Notice tone="warn" icon="cash-outline" style={{ marginTop: 14 }}>
          Aucun règlement encaissé pour le moment. Le solde de {formatMoney(order.resteAPayer || 0)} peut être réglé
          auprès de votre distributeur.
        </Notice>
      ) : null}

      {/* Actions administrateur */}
      {canAssign ? (
        <Card style={{ marginTop: 18 }}>
          <Txt variant="h3">Affecter à un distributeur</Txt>
          <Txt variant="small" color={colors.muted} style={{ marginTop: 3, marginBottom: 12 }}>
            Le stock correspondant sera automatiquement chargé sur le véhicule du distributeur choisi.
          </Txt>
          <Select
            label="Distributeur"
            value={distributeurId}
            options={distributorOptions}
            onChange={(value) => {
              setDistributeurId(value);
              if (actionError) setActionError('');
            }}
            placeholder="Choisir un distributeur"
            icon="bicycle-outline"
            sheetTitle="Distributeurs actifs"
          />
          <Button
            title="Affecter la commande"
            icon="paper-plane-outline"
            loading={busy}
            onPress={assign}
            style={{ marginTop: 12 }}
          />
        </Card>
      ) : null}

      {actionError ? (
        <Notice tone="danger" style={{ marginTop: 12 }}>
          {actionError}
        </Notice>
      ) : null}

      {isAdmin && order.statut === 'EN_ATTENTE' && order.distributeur ? (
        <Notice tone="info" icon="bicycle-outline" style={{ marginTop: 14 }}>
          Commande affectée à {order.distributeur.prenom} {order.distributeur.nom}
          {order.distributeur.matriculeVehicule ? ` (${order.distributeur.matriculeVehicule})` : ''}. En attente de
          livraison.
        </Notice>
      ) : null}

      {isClient && order.statut === 'EN_ATTENTE' ? (
        <Notice tone="gold" icon="phone-portrait-outline" style={{ marginTop: 14 }}>
          Votre commande est bien enregistrée. Un distributeur de votre secteur la prendra en charge très vite. Aucun
          justificatif papier n’est nécessaire : ce reçu numérique fait foi.
        </Notice>
      ) : null}

      {canCancel ? (
        <Button
          title="Annuler la commande"
          icon="close-circle-outline"
          variant="dangerSoft"
          loading={busy}
          onPress={() => setConfirmCancel(true)}
          style={{ marginTop: 18 }}
        />
      ) : null}

      <View style={{ height: 26 }} />

      <ConfirmModal
        visible={confirmCancel}
        title="Annuler cette commande ?"
        message={
          order.statut === 'EN_LIVRAISON'
            ? 'La commande est en cours de tournée. Le stock sera restitué à l’entrepôt et le distributeur ne la livrera pas.'
            : 'Le stock réservé sera immédiatement remis en vente. Cette action est irréversible.'
        }
        confirmLabel="Annuler la commande"
        cancelLabel="Conserver"
        tone="danger"
        loading={busy}
        onConfirm={cancel}
        onCancel={() => setConfirmCancel(false)}
      />
    </Screen>
  );
}

function TrackingStep({ icon, title, sub, done = false, active = false, last = false }) {
  const tone = done ? colors.success : active ? colors.warn : colors.muted;
  return (
    <View style={styles.trackRow}>
      <View style={styles.trackLeft}>
        <View style={[styles.trackDot, { backgroundColor: done ? colors.successBg : active ? colors.warnBg : colors.creamDark }]}>
          <Ionicons name={done ? 'checkmark' : icon} size={15} color={tone} />
        </View>
        {!last ? <View style={[styles.trackLine, done && { backgroundColor: colors.success }]} /> : null}
      </View>
      <View style={{ flex: 1, paddingBottom: last ? 0 : 16 }}>
        <Txt variant="semibold" color={done || active ? colors.ink : colors.muted}>
          {title}
        </Txt>
        {sub ? (
          <Txt variant="small" color={colors.muted} style={{ marginTop: 1, fontSize: 12 }}>
            {sub}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  receiptCard: {
    backgroundColor: colors.paper,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    ...shadow.card,
  },
  receiptTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  receiptBadge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.goldPale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  perforation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    marginHorizontal: -22,
  },
  perfDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.cream },
  receiptAmountRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 12, gap: 10 },
  trackRow: { flexDirection: 'row', gap: 11 },
  trackLeft: { alignItems: 'center', width: 30 },
  trackDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackLine: { width: 2, flex: 1, backgroundColor: colors.line, marginVertical: 3 },
  distRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 10,
    padding: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.cream,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  qtyBox: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: colors.goldPale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: { fontFamily: 'DMSans_700Bold', fontSize: 13, color: colors.burgundy },
  regRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  regIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.successBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
