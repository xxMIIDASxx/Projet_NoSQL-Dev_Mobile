import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Badge from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card, Divider } from '../../components/Card';
import Input from '../../components/Input';
import QtyStepper from '../../components/QtyStepper';
import { ToggleChip } from '../../components/Controls';
import { ErrorState, Loader, Notice } from '../../components/Feedback';
import Screen, { AppHeader } from '../../components/Screen';
import Txt from '../../components/Txt';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage } from '../../lib/api';
import { formatDate, formatMoney, PAYMENT_MODES, PAYMENT_STATUS, ORDER_STATUS } from '../../lib/format';
import { colors, radius } from '../../theme';

function toAmount(value) {
  const parsed = Number(String(value || '').trim().replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : NaN;
}

export default function DistributorOrderDetailScreen({ navigation, route }) {
  const orderId = route.params?.id;
  const toast = useToast();
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('ESPECES');
  const [qtyByLine, setQtyByLine] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const { data: order, loading, error, reload } = useApi(
    () => api.get(`/orders/${orderId}`).then((res) => res.data),
    [orderId],
  );

  // Réinitialise les quantités à livrer (par défaut : tout est livré) à chaque chargement.
  useEffect(() => {
    if (!order?.lignes) return;
    const next = {};
    order.lignes.forEach((line) => {
      next[line.ligneId] = Number(line.quantiteCommandee) || 0;
    });
    setQtyByLine(next);
  }, [order]);

  const status = ORDER_STATUS[order?.statut] || ORDER_STATUS.EN_ATTENTE;
  const paymentStatus = PAYMENT_STATUS[order?.statutPaiement] || PAYMENT_STATUS.NON_APPLICABLE;
  const canClaim = order?.statut === 'EN_ATTENTE' && !order?.distributeur;
  const canDeliver = order?.statut === 'EN_LIVRAISON';
  const canCollect = order?.statut === 'LIVREE' && Number(order?.resteAPayer) > 0.005;

  const deliveredValue = useMemo(() => {
    if (!order?.lignes) return 0;
    if (!canDeliver) {
      return order.lignes.reduce(
        (sum, line) => sum + Number(line.quantiteCommandee || 0) * Number(line.prixUnitaire || 0),
        0,
      );
    }
    return order.lignes.reduce(
      (sum, line) => sum + Number(qtyByLine[line.ligneId] ?? 0) * Number(line.prixUnitaire || 0),
      0,
    );
  }, [order, canDeliver, qtyByLine]);

  const totalUnits = useMemo(
    () =>
      (order?.lignes || []).reduce((sum, line) => sum + Number(qtyByLine[line.ligneId] ?? 0), 0),
    [order, qtyByLine],
  );

  const runAction = async (action, successMessage) => {
    setSubmitting(true);
    setActionError('');
    try {
      const res = await action();
      await reload();
      setPaymentAmount('');
      toast.success(res?.message || successMessage);
    } catch (requestError) {
      const message = errorMessage(requestError);
      setActionError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const claimOrder = () => runAction(
    () => api.post(`/distributor/orders/${orderId}/claim`, {}),
    'Commande prise en charge.',
  );

  const setLineQty = (ligneId, value) => {
    setQtyByLine((prev) => ({ ...prev, [ligneId]: value }));
    if (actionError) setActionError('');
  };

  const submitDelivery = () => {
    if (totalUnits < 1) {
      setActionError('Livrez au moins une unité pour confirmer la livraison.');
      return;
    }
    const amount = paymentAmount.trim() ? toAmount(paymentAmount) : 0;
    if (!Number.isFinite(amount) || amount < 0) {
      setActionError('Saisissez un montant encaissé valide.');
      return;
    }
    if (amount > deliveredValue + 0.005) {
      setActionError(`Le montant encaissé ne peut pas dépasser ${formatMoney(deliveredValue)}.`);
      return;
    }
    if (amount > 0 && !PAYMENT_MODES.some((m) => m.value === paymentMode && !m.disabled)) {
      setActionError('Seul le paiement en espèces est disponible pour le moment.');
      return;
    }
    return runAction(
      () => api.post(`/distributor/orders/${orderId}/deliver`, {
        lignes: (order.lignes || []).map((line) => ({
          ligneId: line.ligneId,
          quantiteLivree: Number(qtyByLine[line.ligneId] ?? 0),
        })),
        paiement: { montant: amount, modePaiement: paymentMode },
      }),
      'Livraison enregistrée.',
    );
  };

  const collectPayment = () => {
    const amount = toAmount(paymentAmount);
    const due = Number(order?.resteAPayer || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      setActionError('Saisissez un montant supérieur à 0.');
      return;
    }
    if (amount > due + 0.005) {
      setActionError(`Le montant ne peut pas dépasser le reste à encaisser (${formatMoney(due)}).`);
      return;
    }
    if (!PAYMENT_MODES.some((m) => m.value === paymentMode && !m.disabled)) {
      setActionError('Seul le paiement en espèces est disponible pour le moment.');
      return;
    }
    return runAction(
      () => api.post(`/distributor/orders/${orderId}/payments`, { montant: amount, modePaiement: paymentMode }),
      'Paiement enregistré.',
    );
  };

  const clientName = order?.client?.nomCommerce || order?.client?.nomComplet || 'Client';
  const showPaymentForm = canDeliver || canCollect;

  return (
    <Screen
      header={<AppHeader title="Détail de commande" subtitle={order?.numero || ''} onBack={navigation.goBack} />}
    >
      {loading && !order ? <Loader label="Chargement de la commande…" /> : null}
      {error && !order ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {order ? (
        <>
          <Card style={{ marginTop: 14 }}>
            <View style={styles.orderHeading}>
              <View style={{ flex: 1 }}>
                <Txt variant="h2">{order.numero}</Txt>
                <Txt variant="small" color={colors.muted} style={{ marginTop: 4 }}>
                  Commandée le {formatDate(order.dateCommande, { time: true })}
                </Txt>
              </View>
              <Badge label={status.label} tone={status.tone} icon={status.icon} />
            </View>
            <Divider style={{ marginVertical: 13 }} />
            <View style={styles.metaRow}>
              <Ionicons name="storefront-outline" size={17} color={colors.burgundy} />
              <View style={{ flex: 1 }}>
                <Txt variant="small" color={colors.muted}>Client</Txt>
                <Txt variant="bodyMedium">{clientName}</Txt>
              </View>
            </View>
            {order.telephoneClient || order.client?.telephone ? (
              <View style={styles.metaRow}>
                <Ionicons name="call-outline" size={17} color={colors.burgundy} />
                <Txt variant="bodyMedium">{order.telephoneClient || order.client?.telephone}</Txt>
              </View>
            ) : null}
            {order.adresseLivraison ? (
              <View style={styles.metaRow}>
                <Ionicons name="location-outline" size={17} color={colors.burgundy} />
                <Txt variant="bodyMedium" style={{ flex: 1 }}>{order.adresseLivraison}</Txt>
              </View>
            ) : null}
            {order.note ? (
              <View style={styles.note}>
                <Txt variant="small" color={colors.inkSoft}>Note du client : {order.note}</Txt>
              </View>
            ) : null}
          </Card>

          <Txt variant="h3" style={{ marginTop: 20, marginBottom: 9 }}>
            {canDeliver ? 'Quantités à livrer' : 'Articles'}
          </Txt>
          <Card>
            {(order.lignes || []).map((line, index) => {
              const qty = Number(qtyByLine[line.ligneId] ?? line.quantiteCommande ?? 0);
              const lineTotal = canDeliver
                ? qty * Number(line.prixUnitaire || 0)
                : Number(line.quantiteCommandee || 0) * Number(line.prixUnitaire || 0);
              const partial = canDeliver && qty < Number(line.quantiteCommandee || 0);
              return (
                <View key={line.ligneId || index} style={styles.line}>
                  <View style={{ flex: 1 }}>
                    <Txt variant="semibold">{line.libelle}</Txt>
                    <Txt variant="small" color={colors.muted} style={{ marginTop: 2 }}>
                      {canDeliver
                        ? `Commandé : ${line.quantiteCommandee} · ${formatMoney(line.prixUnitaire)} / unité`
                        : `${line.quantiteCommandee} × ${formatMoney(line.prixUnitaire)}`}
                    </Txt>
                    {canDeliver ? (
                      <View style={styles.stepperRow}>
                        <QtyStepper
                          value={qty}
                          onChange={(value) => setLineQty(line.ligneId, value)}
                          min={0}
                          max={Number(line.quantiteCommandee) || 0}
                          size="sm"
                          disabled={submitting}
                        />
                        {partial ? <Badge label="Partiel" tone="warn" size="sm" /> : null}
                      </View>
                    ) : order.statut === 'LIVREE' ? (
                      <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, marginTop: 2 }}>
                        Livré : {line.quantiteLivree}/{line.quantiteCommandee}
                      </Txt>
                    ) : null}
                  </View>
                  <Txt variant="smallMedium" color={colors.burgundy}>
                    {formatMoney(lineTotal)}
                  </Txt>
                </View>
              );
            })}
            <Divider style={{ marginVertical: 10 }} />
            <View style={styles.totalRow}>
              <Txt variant="bodyMedium">{canDeliver ? 'Montant livré' : 'Total commande'}</Txt>
              <Txt variant="price" color={colors.burgundy}>
                {formatMoney(canDeliver ? deliveredValue : order.montantTotal)}
              </Txt>
            </View>
            {order.statut === 'LIVREE' ? (
              <View style={[styles.totalRow, { marginTop: 7 }]}>
                <Txt variant="small" color={colors.muted}>Paiement · {paymentStatus.label}</Txt>
                <Txt variant="smallMedium" color={colors.inkSoft}>{formatMoney(order.totalPaye || 0)}</Txt>
              </View>
            ) : null}
          </Card>

          {canClaim ? (
            <Notice tone="cream" icon="hand-left-outline" style={{ marginTop: 14 }}>
              Cette commande appartient à l’un de vos secteurs. Après prise en charge, les produits seront chargés dans votre stock mobile.
            </Notice>
          ) : null}
          {canDeliver ? (
            <Notice tone="info" icon="bicycle-outline" style={{ marginTop: 14 }}>
              Ajustez les quantités réellement remises (livraison partielle possible), puis enregistrez le paiement
              encaissé ou laissez-le pour plus tard.
            </Notice>
          ) : null}
          {canCollect ? (
            <Notice tone="warn" icon="cash-outline" style={{ marginTop: 14 }}>
              Reste à encaisser : {formatMoney(order.resteAPayer)}.
            </Notice>
          ) : null}

          {actionError ? <Notice tone="danger" style={{ marginTop: 12 }}>{actionError}</Notice> : null}
          {canClaim ? (
            <Button
              title="Prendre en charge"
              icon="hand-left-outline"
              loading={submitting}
              onPress={claimOrder}
              style={{ marginTop: 15, marginBottom: 10 }}
            />
          ) : null}

          {showPaymentForm ? (
            <Card style={{ marginTop: 15, marginBottom: 20 }}>
              <Txt variant="h3">{canDeliver ? 'Confirmer la livraison' : 'Encaisser le solde'}</Txt>
              <Txt variant="small" color={colors.muted} style={{ marginTop: 4, marginBottom: 12 }}>
                {canDeliver
                  ? `Montant des articles livrés : ${formatMoney(deliveredValue)}`
                  : `Montant restant : ${formatMoney(order.resteAPayer)}`}
              </Txt>
              <Input
                label="Montant encaissé (DH)"
                value={paymentAmount}
                onChangeText={(value) => {
                  setPaymentAmount(value);
                  if (actionError) setActionError('');
                }}
                placeholder={canDeliver ? '0,00 (aucun paiement)' : 'Montant'}
                keyboardType="decimal-pad"
                icon="cash-outline"
                hint={
                  canDeliver
                    ? 'Laissez vide ou saisissez 0 si le paiement sera fait plus tard.'
                    : 'Saisissez un montant partiel ou la totalité du solde.'
                }
              />
              <View style={styles.paymentMethods}>
                <Txt variant="label" style={{ marginBottom: 7 }}>Mode de paiement</Txt>
                <View style={styles.paymentOptions}>
                  {PAYMENT_MODES.map((m) => (
                    <ToggleChip
                      key={m.value}
                      icon={m.icon}
                      label={m.label}
                      badge={m.soonLabel}
                      disabled={Boolean(m.disabled)}
                      selected={paymentMode === m.value}
                      onPress={() => {
                        if (!m.disabled) setPaymentMode(m.value);
                      }}
                      style={{ flexGrow: 0, flexBasis: '47%' }}
                    />
                  ))}
                </View>
              </View>
              <Button
                title={canDeliver ? 'Confirmer la livraison' : 'Enregistrer le paiement'}
                icon={canDeliver ? 'checkmark-circle-outline' : 'cash-outline'}
                loading={submitting}
                disabled={canDeliver && totalUnits < 1}
                onPress={canDeliver ? submitDelivery : collectPayment}
                style={{ marginTop: 15 }}
              />
            </Card>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  orderHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  note: { marginTop: 12, padding: 10, backgroundColor: colors.cream, borderRadius: radius.sm },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 7 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  paymentMethods: { marginTop: 12 },
  paymentOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
