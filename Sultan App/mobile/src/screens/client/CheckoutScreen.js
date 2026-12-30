import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import Input from '../../components/Input';
import { Button } from '../../components/Button';
import { Card, Divider } from '../../components/Card';
import Txt from '../../components/Txt';
import ProductImage from '../../components/ProductImage';
import { InlineError, Notice } from '../../components/Feedback';
import { KeyValue } from '../../components/DataDisplay';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage } from '../../lib/api';
import { formatMoney, pluralize } from '../../lib/format';
import { colors, radius } from '../../theme';

export default function CheckoutScreen({ navigation }) {
  const { user } = useAuth();
  const { items, count, total, clear } = useCart();
  const toast = useToast();
  const client = user?.client;

  const [adresse, setAdresse] = useState(client?.adresse || '');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { totalHt, tvaAmount } = useMemo(() => {
    const ht = items.reduce((sum, item) => sum + (item.prixUnitaire / (1 + (Number(item.tva) || 0) / 100)) * item.quantite, 0);
    return { totalHt: ht, tvaAmount: total - ht };
  }, [items, total]);

  const submit = async () => {
    setError('');
    if (adresse.trim().length < 6) {
      setError('Merci de renseigner une adresse de livraison complète.');
      return;
    }
    if (!items.length) {
      setError('Votre panier est vide.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/orders', {
        items: items.map((item) => ({ articleId: item.articleId, quantite: item.quantite })),
        adresseLivraison: adresse.trim(),
        note: note.trim() || undefined,
      });
      clear();
      toast.success(res.message || 'Commande confirmée et enregistrée.');
      navigation.replace('OrderDetail', { id: res.data.id });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen
      keyboard
      header={<AppHeader title="Finaliser la commande" subtitle="Livraison & récapitulatif" onBack={navigation.goBack} />}
      footer={
        items.length ? (
          <Button
            title={`Confirmer la commande · ${formatMoney(total)}`}
            icon="checkmark-circle-outline"
            size="lg"
            loading={loading}
            onPress={submit}
          />
        ) : null
      }
    >
      {items.length === 0 ? (
        <Notice tone="warn" title="Panier vide" style={{ marginTop: 12 }}>
          Votre panier a été vidé. Revenez au catalogue pour choisir vos thés.
        </Notice>
      ) : (
        <>
          <Card>
            <View style={styles.cardHead}>
              <View style={styles.stepIcon}>
                <Ionicons name="location-outline" size={18} color={colors.burgundy} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="h3">Adresse de livraison</Txt>
                <Txt variant="small" color={colors.muted} style={{ marginTop: 1 }}>
                  {client?.nomCommerce || user?.nomComplet}
                </Txt>
              </View>
            </View>

            <Input
              label="Adresse complète *"
              value={adresse}
              onChangeText={(v) => {
                setAdresse(v);
                if (error) setError('');
              }}
              placeholder="N°, rue, quartier, ville"
              icon="map-outline"
              multiline
              style={{ marginTop: 12 }}
            />

            <View style={styles.sectorBox}>
              <Ionicons name="navigate-circle-outline" size={18} color={colors.goldDeep} />
              <View style={{ flex: 1 }}>
                <Txt variant="label">Secteur de rattachement</Txt>
                <Txt variant="smallMedium" color={colors.inkSoft} style={{ marginTop: 1 }}>
                  {client?.secteurLibelle
                    ? `${client.secteurLibelle}${client.ville ? ` · ${client.ville}` : ''}`
                    : 'Secteur non défini'}
                </Txt>
              </View>
              {client?.secteurLibelle ? (
                <Txt variant="small" color={colors.success} style={{ fontFamily: 'DMSans_600SemiBold', fontSize: 11.5 }}>
                  Couvert
                </Txt>
              ) : null}
            </View>
            {!client?.secteurLibelle ? (
              <Txt variant="small" color={colors.warn} style={{ marginTop: 7, fontSize: 11.5, lineHeight: 16 }}>
                Astuce : renseignez votre secteur dans votre profil pour que la commande soit proposée en priorité
                au distributeur de votre zone.
              </Txt>
            ) : null}

            <Input
              label="Note pour le distributeur (optionnel)"
              value={note}
              onChangeText={setNote}
              placeholder="Ex. Appeler avant d’arriver, livrer après 15 h…"
              icon="chatbubble-ellipses-outline"
              multiline
              maxLength={500}
              style={{ marginTop: 12 }}
            />
          </Card>

          <Card style={{ marginTop: 14 }}>
            <Txt variant="h3" style={{ marginBottom: 10 }}>
              Votre sélection ({pluralize(count, 'article')})
            </Txt>
            {items.map((item) => (
              <View key={item.articleId} style={styles.line}>
                <ProductImage
                  product={{ refThe: item.refThe, famille: item.famille, imageUrl: item.imageUrl }}
                  style={styles.thumb}
                  rounded={radius.sm}
                />
                <View style={{ flex: 1 }}>
                  <Txt variant="semibold" numberOfLines={2} style={{ fontSize: 13.5, lineHeight: 18 }}>
                    {item.libelle}
                  </Txt>
                  <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, marginTop: 2 }}>
                    {item.quantite} × {formatMoney(item.prixUnitaire)}
                  </Txt>
                </View>
                <Txt variant="semibold" color={colors.burgundy} style={{ fontSize: 13.5 }}>
                  {formatMoney(item.prixUnitaire * item.quantite)}
                </Txt>
              </View>
            ))}
            <Divider style={{ marginVertical: 10 }} />
            <KeyValue label="Sous-total HT" value={formatMoney(totalHt)} />
            <KeyValue label="TVA" value={formatMoney(tvaAmount)} />
            <Divider style={{ marginVertical: 8 }} />
            <KeyValue label="Total à régler" value={formatMoney(total)} strong tone="gold" />
          </Card>

          <Notice tone="success" icon="wallet-outline" title="Paiement à la livraison" style={{ marginTop: 14 }}>
            Vous réglerez votre commande en espèces au distributeur lors de la remise de vos thés. Le paiement par
            carte bancaire sera bientôt disponible. Le reçu numérique sera disponible instantanément dans « Commandes ».
          </Notice>

          <InlineError message={error} style={{ marginTop: 12 }} />

          <View style={styles.secureRow}>
            <Ionicons name="shield-checkmark-outline" size={14} color={colors.muted} />
            <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
              Transaction sécurisée · le stock est réservé dès la confirmation.
            </Txt>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F7E3E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: colors.cream,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 10,
    paddingHorizontal: 11,
    marginTop: 12,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  thumb: { width: 44, height: 44 },
  secureRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 14 },
});
