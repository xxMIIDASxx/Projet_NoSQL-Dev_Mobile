import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import ProductImage from '../../components/ProductImage';
import Badge from '../../components/Badge';
import Txt from '../../components/Txt';
import { Button } from '../../components/Button';
import QtyStepper from '../../components/QtyStepper';
import SheetModal from '../../components/SheetModal';
import Input from '../../components/Input';
import { Divider } from '../../components/Card';
import { InlineError, Loader, ErrorState, Notice } from '../../components/Feedback';
import { StarRating } from '../../components/Controls';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { useApi } from '../../hooks/useApi';
import { api, errorMessage } from '../../lib/api';
import {
  FAMILLE_META,
  formatDate,
  formatMoney,
  formatNumber,
  pluralize,
} from '../../lib/format';
import { colors, radius, shadow } from '../../theme';

export default function ProductDetailScreen({ navigation, route }) {
  const { id, product: initialProduct } = route.params || {};
  const { user, snapshot } = useAuth();
  const { add, count } = useCart();
  const toast = useToast();
  const [qty, setQty] = useState(1);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewNote, setReviewNote] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const { data, loading, refreshing, error, refresh, reload, setData } = useApi(
    () => api.get(`/products/${id}`).then((res) => res.data),
    [id],
    {
      fallback: async () => {
        const cached = snapshot?.catalogue?.find((p) => p.id === id);
        return cached || initialProduct || null;
      },
    },
  );

  const product = data || initialProduct;
  const isClient = user?.role === 'CLIENT';

  const fiche = product?.fiche;
  const avis = useMemo(() => {
    const list = Array.isArray(fiche?.avis) ? [...fiche.avis] : [];
    return list.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  }, [fiche]);
  const visibleAvis = showAllReviews ? avis : avis.slice(0, 3);

  if (!product) {
    if (loading) return <Screen scroll={false} header={<AppHeader title="Fiche produit" onBack={navigation.goBack} />}><Loader /></Screen>;
    return (
      <Screen scroll={false} header={<AppHeader title="Fiche produit" onBack={navigation.goBack} />}>
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      </Screen>
    );
  }

  const stock = Number(product.stockEntrepot ?? 0);
  const available = Boolean(product.disponible) && stock > 0;
  const maxQty = Math.min(stock, 99);
  const familleMeta = FAMILLE_META[product.famille] || { icon: 'leaf-outline', color: colors.goldDeep, bg: colors.goldPale };

  const handleAdd = () => {
    if (!available) return;
    if (add(product, qty)) {
      toast.success(`${qty} × ${product.libelle} ajouté${qty > 1 ? 's' : ''} au panier.`);
      setQty(1);
    }
  };

  const openReview = () => {
    setReviewNote(0);
    setReviewText('');
    setReviewError('');
    setReviewOpen(true);
  };

  const submitReview = async () => {
    setReviewError('');
    if (reviewNote < 1) {
      setReviewError('Sélectionnez une note de 1 à 5 étoiles.');
      return;
    }
    if (reviewText.trim().length < 3) {
      setReviewError('Votre commentaire doit contenir au moins 3 caractères.');
      return;
    }
    setReviewLoading(true);
    try {
      const res = await api.post(`/products/${id}/reviews`, {
        note: reviewNote,
        commentaire: reviewText.trim(),
      });
      setData(res.data);
      setReviewOpen(false);
      setShowAllReviews(true);
      toast.success(res.message || 'Merci pour votre avis vérifié.');
    } catch (err) {
      setReviewError(errorMessage(err));
    } finally {
      setReviewLoading(false);
    }
  };

  const InfoTile = ({ icon, label, value, tone }) => (
    <View style={styles.infoTile}>
      <View style={[styles.infoIcon, tone === 'gold' ? { backgroundColor: colors.goldPale } : null]}>
        <Ionicons name={icon} size={17} color={tone === 'gold' ? colors.goldDeep : colors.burgundy} />
      </View>
      <Txt variant="caption" color={colors.muted} style={{ marginTop: 7, fontSize: 9.5 }}>
        {label}
      </Txt>
      <Txt variant="semibold" style={{ marginTop: 2, fontSize: 13 }} numberOfLines={2}>
        {value}
      </Txt>
    </View>
  );

  return (
    <>
      <Screen
        refreshing={refreshing}
        onRefresh={refresh}
        header={
          <AppHeader
            title="Fiche produit"
            subtitle={product.refThe}
            onBack={navigation.goBack}
            right={
              isClient ? (
                <Pressable
                  onPress={() => navigation.navigate('Main', { screen: 'ClientCart' })}
                  accessibilityRole="button"
                  accessibilityLabel={`Panier, ${count} article(s)`}
                  style={styles.cartBtn}
                >
                  <Ionicons name="bag-handle-outline" size={19} color={colors.burgundy} />
                  {count > 0 ? (
                    <View style={styles.cartBadge}>
                      <Txt style={styles.cartBadgeText}>{count > 99 ? '99+' : count}</Txt>
                    </View>
                  ) : null}
                </Pressable>
              ) : null
            }
          />
        }
        footer={
          isClient ? (
            <View style={styles.footerRow}>
              {available ? (
                <>
                  <QtyStepper value={qty} onChange={setQty} min={1} max={maxQty} />
                  <Button
                    title={`Ajouter · ${formatMoney(qty * product.prixUnitaire)}`}
                    icon="bag-add-outline"
                    onPress={handleAdd}
                    style={{ flex: 1 }}
                  />
                </>
              ) : (
                <View style={styles.unavailable}>
                  <Ionicons name="alert-circle-outline" size={17} color={colors.danger} />
                  <Txt variant="smallMedium" color={colors.danger}>
                    Momentanément indisponible — revenez bientôt.
                  </Txt>
                </View>
              )}
            </View>
          ) : null
        }
      >
        <View style={styles.imageWrap}>
          <ProductImage product={product} style={{ width: '100%', aspectRatio: 1 }} rounded={radius.xl} />
          <View style={styles.imageBadge}>
            <Badge label={product.famille} tone="gold" icon={familleMeta.icon} />
          </View>
          {!available ? (
            <View style={styles.ruptureBadge}>
              <Badge label="Rupture de stock" tone="danger" icon="close-circle-outline" />
            </View>
          ) : null}
        </View>

        <View style={{ marginTop: 16 }}>
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Txt variant="h1" style={{ fontSize: 27, lineHeight: 33 }}>
                {product.libelle}
              </Txt>
              <View style={styles.metaRow}>
                <Ionicons name="location-outline" size={13} color={colors.muted} />
                <Txt variant="small" color={colors.muted}>
                  {product.origine || 'Origine non précisée'}
                </Txt>
                <View style={styles.dot} />
                <Txt variant="small" color={colors.muted}>
                  {product.conditionnement}
                </Txt>
              </View>
            </View>
          </View>

          <View style={styles.priceRow}>
            <View style={{ flex: 1 }}>
              <Txt variant="priceLarge">{formatMoney(product.prixUnitaire)}</Txt>
              <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, marginTop: 1 }}>
                TVA {formatNumber(product.tva, 0)} % incluse · {formatMoney(product.prixHt)} HT
              </Txt>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 5 }}>
              <Badge
                label={available ? (stock <= 10 ? `Plus que ${stock} en stock` : 'Disponible') : 'Indisponible'}
                tone={available ? (stock <= 10 ? 'warn' : 'success') : 'danger'}
                icon={available ? 'checkmark-circle-outline' : 'close-circle-outline'}
              />
              {fiche?.noteMoyenne ? (
                <View style={styles.ratingRow}>
                  <StarRating value={fiche.noteMoyenne} size={13} />
                  <Txt variant="small" color={colors.inkSoft} style={{ fontFamily: 'DMSans_600SemiBold' }}>
                    {formatNumber(fiche.noteMoyenne, 1)} · {pluralize(fiche.nombreAvis || 0, 'avis')}
                  </Txt>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {fiche?.accroche ? (
          <View style={styles.accrocheBox}>
            <Ionicons name="sparkles-outline" size={16} color={colors.goldDeep} style={{ marginTop: 2 }} />
            <Txt style={styles.accroche}>{fiche.accroche}</Txt>
          </View>
        ) : null}

        {fiche ? (
          <>
            {(fiche.temperatureInfusion || fiche.tempsInfusion || fiche.intensite) ? (
              <View style={styles.infoGrid}>
                {fiche.temperatureInfusion ? (
                  <InfoTile icon="thermometer-outline" label="Température" value={`${fiche.temperatureInfusion} °C`} />
                ) : null}
                {fiche.tempsInfusion ? (
                  <InfoTile icon="time-outline" label="Infusion" value={fiche.tempsInfusion} />
                ) : null}
                {fiche.intensite ? (
                  <View style={styles.infoTile}>
                    <View style={styles.infoIcon}>
                      <Ionicons name="flame-outline" size={17} color={colors.burgundy} />
                    </View>
                    <Txt variant="caption" color={colors.muted} style={{ marginTop: 7, fontSize: 9.5 }}>
                      Intensité
                    </Txt>
                    <View style={{ flexDirection: 'row', gap: 3, marginTop: 6 }}>
                      {Array.from({ length: 5 }, (_, i) => (
                        <View
                          key={i}
                          style={[
                            styles.intensityDot,
                            { backgroundColor: i < fiche.intensite ? colors.gold : colors.creamDark },
                          ]}
                        />
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {fiche.notesDegustation?.length ? (
              <View style={{ marginTop: 18 }}>
                <Txt variant="caption" color={colors.goldDeep} style={{ marginBottom: 8 }}>
                  Notes de dégustation
                </Txt>
                <View style={styles.tagsWrap}>
                  {fiche.notesDegustation.map((note, index) => (
                    <View key={`${note}-${index}`} style={styles.noteChip}>
                      <Ionicons name="leaf-outline" size={12} color={colors.goldDeep} />
                      <Txt variant="smallMedium" color={colors.inkSoft} style={{ fontFamily: 'DMSans_600SemiBold' }}>
                        {note}
                      </Txt>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {fiche.histoire ? (
              <View style={{ marginTop: 20 }}>
                <Txt variant="h3" style={{ marginBottom: 7 }}>
                  L’histoire de ce thé
                </Txt>
                <Txt variant="body" color={colors.inkSoft} style={{ lineHeight: 23 }}>
                  {fiche.histoire}
                </Txt>
                {fiche.terroir ? (
                  <View style={styles.terroir}>
                    <Ionicons name="earth-outline" size={15} color={colors.goldDeep} />
                    <Txt variant="smallMedium" color={colors.inkSoft} style={{ flex: 1 }}>
                      Terroir : {fiche.terroir}
                    </Txt>
                  </View>
                ) : null}
              </View>
            ) : null}

            {fiche.bienfaits?.length ? (
              <View style={{ marginTop: 20 }}>
                <Txt variant="h3" style={{ marginBottom: 9 }}>
                  Bienfaits & vertus
                </Txt>
                <View style={styles.benefitsBox}>
                  {fiche.bienfaits.map((b, i) => (
                    <View key={`${b}-${i}`} style={styles.bulletRow}>
                      <View style={styles.bulletIcon}>
                        <Ionicons name="checkmark" size={12} color={colors.success} />
                      </View>
                      <Txt variant="small" color={colors.inkSoft} style={{ flex: 1, lineHeight: 19 }}>
                        {b}
                      </Txt>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {fiche.conseils?.length ? (
              <View style={{ marginTop: 20 }}>
                <Txt variant="h3" style={{ marginBottom: 9 }}>
                  Les conseils de notre maître de thé
                </Txt>
                {fiche.conseils.map((c, i) => (
                  <View key={`${c}-${i}`} style={[styles.bulletRow, { marginBottom: 7 }]}>
                    <View style={[styles.bulletIcon, { backgroundColor: colors.goldPale }]}>
                      <Txt style={{ fontFamily: 'DMSans_700Bold', fontSize: 10.5, color: colors.goldDeep }}>
                        {i + 1}
                      </Txt>
                    </View>
                    <Txt variant="small" color={colors.inkSoft} style={{ flex: 1, lineHeight: 19 }}>
                      {c}
                    </Txt>
                  </View>
                ))}
              </View>
            ) : null}

            {fiche.conservation ? (
              <View style={styles.conservation}>
                <Ionicons name="file-tray-outline" size={17} color={colors.goldDeep} />
                <View style={{ flex: 1 }}>
                  <Txt variant="label" style={{ marginBottom: 2 }}>
                    Conservation
                  </Txt>
                  <Txt variant="small" color={colors.inkSoft} style={{ lineHeight: 18 }}>
                    {fiche.conservation}
                  </Txt>
                </View>
              </View>
            ) : null}
          </>
        ) : (
          <Notice tone="cream" style={{ marginTop: 16 }}>
            La fiche détaillée de ce thé n’est pas encore renseignée. Les informations essentielles restent
            disponibles ci-dessus.
          </Notice>
        )}

        <Divider style={{ marginTop: 24 }} />

        <View style={styles.reviewsHead}>
          <View style={{ flex: 1 }}>
            <Txt variant="h2">Avis vérifiés</Txt>
            <Txt variant="small" color={colors.muted} style={{ marginTop: 2 }}>
              {fiche?.noteMoyenne
                ? `${formatNumber(fiche.noteMoyenne, 1)} / 5 · ${pluralize(fiche.nombreAvis || 0, 'avis client')}`
                : 'Aucun avis pour le moment'}
            </Txt>
          </View>
          {isClient ? (
            <Button
              title="Donner mon avis"
              icon="create-outline"
              variant="outline"
              size="sm"
              fullWidth={false}
              onPress={openReview}
            />
          ) : null}
        </View>

        {avis.length === 0 ? (
          <View style={styles.noReview}>
            <Ionicons name="chatbubbles-outline" size={23} color={colors.goldDeep} />
            <Txt variant="semibold" align="center" style={{ marginTop: 7 }}>
              Soyez le premier à partager votre dégustation
            </Txt>
            <Txt variant="small" color={colors.muted} align="center" style={{ marginTop: 4, lineHeight: 18 }}>
              Seuls les clients ayant reçu ce thé dans une commande livrée peuvent déposer un avis vérifié.
            </Txt>
          </View>
        ) : (
          <>
            {visibleAvis.map((item) => (
              <View key={item.id || `${item.auteur}-${item.date}`} style={styles.reviewCard}>
                <View style={{ flex: 1 }}>
                  <Txt variant="semibold" numberOfLines={1}>
                    {item.auteur || 'Client Sultan Tea'}
                  </Txt>
                  <Txt variant="small" color={colors.muted} style={{ fontSize: 11 }}>
                    Achat vérifié · {formatDate(item.date)}
                  </Txt>
                </View>
                <Badge label={formatNumber(item.note, 0)} tone="gold" icon="star" size="sm" />
                <StarRating value={item.note} size={13} style={{ marginTop: 6 }} />
                <Txt variant="small" color={colors.inkSoft} style={{ marginTop: 5, lineHeight: 19 }}>
                  {item.commentaire}
                </Txt>
              </View>
            ))}
            {avis.length > 3 ? (
              <Button
                title={showAllReviews ? 'Réduire les avis' : `Voir les ${avis.length} avis`}
                variant="ghost"
                size="sm"
                icon={showAllReviews ? 'chevron-up' : 'chevron-down'}
                onPress={() => setShowAllReviews((v) => !v)}
                style={{ marginTop: 2 }}
              />
            ) : null}
          </>
        )}

        <Txt variant="small" color={colors.muted} align="center" style={{ marginTop: 22, fontSize: 11.5, lineHeight: 16 }}>
          Prix TTC en dirhams. La disponibilité est actualisée en temps réel à partir du stock de l’entrepôt.
        </Txt>
      </Screen>

      <SheetModal
        visible={reviewOpen}
        title="Partager mon avis"
        subtitle={`${product.libelle} · ${product.refThe}`}
        onClose={() => (reviewLoading ? null : setReviewOpen(false))}
        footer={
          <>
            <InlineError message={reviewError} style={{ marginBottom: 10 }} />
            <Button
              title="Publier mon avis"
              icon="send-outline"
              loading={reviewLoading}
              onPress={submitReview}
            />
          </>
        }
      >
        <Txt variant="label" style={{ marginBottom: 6 }}>
          Votre note
        </Txt>
        <View style={styles.reviewStars}>
          <StarRating value={reviewNote} onChange={setReviewNote} size={34} />
          <Txt variant="smallMedium" color={colors.inkSoft}>
            {reviewNote ? `${reviewNote} / 5` : 'Touchez les étoiles'}
          </Txt>
        </View>
        <Input
          label="Votre commentaire"
          value={reviewText}
          onChangeText={(v) => {
            setReviewText(v);
            if (reviewError) setReviewError('');
          }}
          placeholder="Arômes, moment de dégustation, conseils de préparation…"
          icon="chatbubble-ellipses-outline"
          multiline
          maxLength={800}
          style={{ marginTop: 14 }}
          hint={`${reviewText.length}/800 caractères`}
        />
        <Notice tone="gold" style={{ marginTop: 12, marginBottom: 8 }}>
          Les avis sont réservés aux clients ayant reçu ce thé dans une commande livrée.
        </Notice>
      </SheetModal>
    </>
  );
}

const styles = StyleSheet.create({
  cartBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    paddingHorizontal: 4,
    backgroundColor: colors.gold,
    borderWidth: 1.5,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadgeText: { fontFamily: 'DMSans_700Bold', fontSize: 9.5, lineHeight: 11, color: colors.burgundyDeep },
  imageWrap: { position: 'relative' },
  imageBadge: { position: 'absolute', top: 12, left: 12 },
  ruptureBadge: { position: 'absolute', top: 12, right: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.sand, marginHorizontal: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  accrocheBox: {
    flexDirection: 'row',
    gap: 9,
    backgroundColor: colors.goldPale,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#E8D29A',
    padding: 14,
    marginTop: 16,
  },
  accroche: {
    flex: 1,
    fontFamily: 'PlayfairDisplay_400Regular_Italic',
    fontSize: 16,
    lineHeight: 23,
    color: colors.burgundyDark,
  },
  infoGrid: { flexDirection: 'row', gap: 10, marginTop: 14 },
  infoTile: {
    flex: 1,
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 11,
    alignItems: 'flex-start',
  },
  infoIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F7E3E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  intensityDot: { width: 9, height: 9, borderRadius: 5 },
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  noteChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.paper,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  terroir: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 12,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  benefitsBox: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 13,
    gap: 9,
  },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  bulletIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.successBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  conservation: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.creamDark,
    borderRadius: radius.lg,
    padding: 13,
    marginTop: 18,
  },
  reviewsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
    marginBottom: 12,
  },
  noReview: {
    alignItems: 'center',
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    borderStyle: 'dashed',
    padding: 22,
  },
  reviewCard: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 13,
    marginBottom: 10,
  },
  reviewStars: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  unavailable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.dangerBg,
    borderRadius: radius.md,
    paddingVertical: 13,
    paddingHorizontal: 12,
  },
});
