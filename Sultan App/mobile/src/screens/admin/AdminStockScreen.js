import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import { StatCard, SectionHeader } from '../../components/DataDisplay';
import { Button, IconButton } from '../../components/Button';
import { Card } from '../../components/Card';
import { ChipsRow } from '../../components/Controls';
import Select from '../../components/Select';
import QtyStepper from '../../components/QtyStepper';
import SheetModal from '../../components/SheetModal';
import Badge from '../../components/Badge';
import Avatar from '../../components/Avatar';
import ProductImage from '../../components/ProductImage';
import Txt from '../../components/Txt';
import { EmptyState, ErrorState, InlineError, Loader, Notice } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage } from '../../lib/api';
import { formatDate, formatMoney, formatMoneyCompact, formatNumber, normalizeText, pluralize } from '../../lib/format';
import { colors, radius, shadow } from '../../theme';

export default function AdminStockScreen({ navigation }) {
  const { snapshot } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('entrepot');
  const [search, setSearch] = useState('');
  const [transferOpen, setTransferOpen] = useState(false);

  const { data, loading, refreshing, error, fromCache, refresh, reload } = useApi(
    () => api.get('/admin/stock').then((res) => res.data),
    [],
    { fallback: async () => snapshot?.stock || null },
  );
  useReloadOnFocus(reload);

  const { data: users } = useApi(
    () => api.get('/admin/users?role=DISTRIBUTEUR').then((res) => res.data),
    [],
  );

  const distributeurs = useMemo(
    () => (Array.isArray(users) ? users.filter((u) => u.actif) : []),
    [users],
  );

  const produits = data?.produits || [];
  const stockDistributeurs = data?.stockDistributeurs || [];
  const totaux = data?.totaux || {};

  const filteredProduits = useMemo(() => {
    const q = normalizeText(search);
    return produits.filter((p) => !q || normalizeText(`${p.libelle} ${p.refThe} ${p.famille}`).includes(q));
  }, [produits, search]);

  const groupedDist = useMemo(() => {
    const q = normalizeText(search);
    const map = new Map();
    stockDistributeurs
      .filter((row) => !q || normalizeText(`${row.distributeur} ${row.vdrid} ${row.libelle}`).includes(q))
      .forEach((row) => {
        const key = row.vdrid;
        if (!map.has(key)) map.set(key, { vdrid: row.vdrid, distributeur: row.distributeur, lignes: [], valeur: 0, unites: 0 });
        const g = map.get(key);
        g.lignes.push(row);
        g.valeur += row.valeur || 0;
        g.unites += row.quantite || 0;
      });
    return [...map.values()];
  }, [stockDistributeurs, search]);

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={
        <AppHeader
          brand
          title="Stock"
          subtitle="Entrepôt & véhicules distributeurs"
          right={
            <IconButton
              icon="swap-horizontal"
              variant="primary"
              size={40}
              onPress={() => setTransferOpen(true)}
              accessibilityLabel="Transférer du stock"
            />
          }
        />
      }
    >
      {fromCache ? (
        <Notice tone="cream" icon="cloud-offline-outline" style={{ marginBottom: 12 }}>
          Instantané hors-ligne : dernières données synchronisées.
        </Notice>
      ) : null}

      <View style={styles.kpiRow}>
        <StatCard
          label="Entrepôt"
          value={formatNumber(totaux.unitesEntrepot || 0, 0)}
          sub={`Unités · ${formatMoneyCompact(totaux.valeurEntrepot || 0)}`}
          icon="business-outline"
          variant="gold"
        />
        <StatCard
          label="Chez les livreurs"
          value={formatNumber(totaux.unitesDistribuees || 0, 0)}
          sub={`Unités · ${formatMoneyCompact(totaux.valeurDistribuee || 0)}`}
          icon="bicycle-outline"
        />
      </View>

      <Button
        title="Nouveau transfert vers un distributeur"
        icon="swap-horizontal"
        onPress={() => setTransferOpen(true)}
        style={{ marginTop: 12 }}
      />

      <ChipsRow
        options={[
          { value: 'entrepot', label: 'Entrepôt', icon: 'business-outline', count: produits.length },
          { value: 'distributeurs', label: 'Véhicules', icon: 'bicycle-outline', count: stockDistributeurs.length },
        ]}
        value={tab}
        onChange={setTab}
        style={{ marginTop: 12 }}
      />

      {loading && !data ? (
        <Loader label="Chargement du stock…" />
      ) : error && !data ? (
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      ) : (
        <>
          {tab === 'entrepot' ? (
            <>
              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={17} color={colors.muted} />
                <SearchInput value={search} onChangeText={setSearch} placeholder="Rechercher un produit…" />
              </View>
              {filteredProduits.length === 0 ? (
                <EmptyState compact icon="cube-outline" title="Aucun produit" message="Aucun article ne correspond à cette recherche." />
              ) : (
                filteredProduits.map((p) => (
                  <View key={p.id} style={styles.rowCard}>
                    <ProductImage product={p} style={styles.thumb} rounded={12} />
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Txt variant="semibold" numberOfLines={1} style={{ flex: 1 }}>
                          {p.libelle}
                        </Txt>
                        {!p.actif ? <Badge label="Archivé" tone="muted" size="sm" /> : null}
                      </View>
                      <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, marginTop: 1 }}>
                        {p.famille} · {p.refThe} · {formatMoney(p.prixUnitaire)}
                      </Txt>
                      <View style={styles.stockLine}>
                        <Badge
                          label={`Entrepôt ${formatNumber(p.stockEntrepot, 0)}`}
                          tone={p.stockEntrepot === 0 ? 'danger' : p.stockEntrepot <= 15 ? 'warn' : 'success'}
                          size="sm"
                        />
                        <Badge label={`Véhicules ${formatNumber(p.stockDistribue, 0)}`} tone="info" size="sm" />
                      </View>
                    </View>
                  </View>
                ))
              )}
            </>
          ) : groupedDist.length === 0 ? (
            <EmptyState
              icon="bicycle-outline"
              title="Aucun stock embarqué"
              message="Les quantités transférées aux distributeurs apparaîtront ici."
              actionLabel="Transférer du stock"
              onAction={() => setTransferOpen(true)}
            />
          ) : (
            groupedDist.map((g) => (
              <Card key={g.vdrid} style={{ marginTop: 12 }}>
                <View style={styles.distHead}>
                  <Avatar name={g.distributeur} size={38} tone="gold" />
                  <View style={{ flex: 1 }}>
                    <Txt variant="title">{g.distributeur}</Txt>
                    <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                      {g.vdrid} · {pluralize(g.unites, 'unité')} · {formatMoney(g.valeur, { decimals: 0 })}
                    </Txt>
                  </View>
                </View>
                {g.lignes.map((row, index) => (
                  <View key={`${row.articleId}-${index}`} style={styles.distLine}>
                    <Txt variant="smallMedium" color={colors.ink} numberOfLines={1} style={{ flex: 1 }}>
                      {row.libelle}
                    </Txt>
                    <Txt variant="smallMedium" color={colors.burgundy} style={{ fontFamily: 'DMSans_700Bold' }}>
                      × {row.quantite}
                    </Txt>
                    <Txt variant="small" color={colors.muted} style={{ width: 76, textAlign: 'right', fontSize: 11.5 }}>
                      {formatMoney(row.valeur, { decimals: 0 })}
                    </Txt>
                  </View>
                ))}
              </Card>
            ))
          )}
        </>
      )}

      <View style={{ height: 16 }} />

      <TransferModal
        visible={transferOpen}
        onClose={() => setTransferOpen(false)}
        distributeurs={distributeurs}
        produits={produits}
        onDone={async (message) => {
          setTransferOpen(false);
          toast.success(message);
          await reload();
        }}
        onError={(message) => toast.error(message)}
      />
    </Screen>
  );
}

function SearchInput({ value, onChangeText, placeholder }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      style={styles.searchInput}
      autoCapitalize="none"
      autoCorrect={false}
    />
  );
}

function TransferModal({ visible, onClose, distributeurs, produits, onDone, onError }) {
  const [distributeurId, setDistributeurId] = useState(null);
  const [articleId, setArticleId] = useState(null);
  const [quantite, setQuantite] = useState(1);
  const [lines, setLines] = useState([]);
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const activeProducts = useMemo(() => produits.filter((p) => p.actif), [produits]);
  const selectedProduct = activeProducts.find((p) => p.id === articleId) || null;

  const distOptions = distributeurs.map((d) => ({
    value: d.details?.vdrid || d.id,
    label: d.nomComplet,
    sublabel: d.details?.secteurs?.map((s) => s.libelle).join(', ') || d.email,
    icon: 'bicycle-outline',
  }));

  const productOptions = activeProducts.map((p) => ({
    value: p.id,
    label: p.libelle,
    sublabel: `${p.refThe} · entrepôt ${p.stockEntrepot} · ${formatMoney(p.prixUnitaire, { decimals: 0 })}`,
    icon: 'leaf-outline',
  }));

  const reset = () => {
    setDistributeurId(null);
    setArticleId(null);
    setQuantite(1);
    setLines([]);
    setFormError('');
  };

  const close = () => {
    if (loading) return;
    reset();
    onClose();
  };

  const addLine = () => {
    setFormError('');
    if (!selectedProduct) {
      setFormError('Choisissez un thé à transférer.');
      return;
    }
    const qty = Math.round(Number(quantite) || 0);
    if (qty < 1) {
      setFormError('La quantité doit être au moins égale à 1.');
      return;
    }
    const already = lines.find((l) => l.articleId === selectedProduct.id)?.quantite || 0;
    if (already + qty > selectedProduct.stockEntrepot) {
      setFormError(`Stock entrepôt insuffisant pour « ${selectedProduct.libelle} » (${selectedProduct.stockEntrepot} disponible).`);
      return;
    }
    setLines((prev) => {
      const found = prev.find((l) => l.articleId === selectedProduct.id);
      if (found) return prev.map((l) => (l.articleId === selectedProduct.id ? { ...l, quantite: l.quantite + qty } : l));
      return [
        ...prev,
        { articleId: selectedProduct.id, libelle: selectedProduct.libelle, refThe: selectedProduct.refThe, quantite: qty, stock: selectedProduct.stockEntrepot },
      ];
    });
    setArticleId(null);
    setQuantite(1);
  };

  const submit = async () => {
    setFormError('');
    if (!distributeurId) {
      setFormError('Choisissez le distributeur qui recevra le stock.');
      return;
    }
    if (!lines.length) {
      setFormError('Ajoutez au moins un thé au transfert.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/admin/stock/transfer', {
        distributeurId,
        items: lines.map((l) => ({ articleId: l.articleId, quantite: l.quantite })),
      });
      reset();
      await onDone(res.message || 'Transfert effectué.');
    } catch (err) {
      const message = errorMessage(err);
      setFormError(message);
      onError(message);
    } finally {
      setLoading(false);
    }
  };

  const total = lines.reduce((sum, l) => sum + l.quantite, 0);

  return (
    <SheetModal
      visible={visible}
      title="Transfert de stock"
      subtitle="Entrepôt → véhicule distributeur"
      onClose={close}
      footer={
        <Button
          title={loading ? 'Transfert en cours…' : `Valider le transfert${total ? ` · ${pluralize(total, 'unité')}` : ''}`}
          icon="checkmark-circle-outline"
          loading={loading}
          onPress={submit}
        />
      }
    >
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Select
          label="Distributeur *"
          value={distributeurId}
          options={distOptions}
          onChange={(v) => {
            setDistributeurId(v);
            if (formError) setFormError('');
          }}
          placeholder="Choisir un distributeur actif"
          icon="bicycle-outline"
          sheetTitle="Distributeurs actifs"
        />

        <View style={styles.addBox}>
          <Txt variant="label" style={{ marginBottom: 6 }}>
            Ajouter un thé
          </Txt>
          <Select
            value={articleId}
            options={productOptions}
            onChange={(v) => {
              setArticleId(v);
              setQuantite(1);
              if (formError) setFormError('');
            }}
            placeholder="Choisir un thé"
            icon="leaf-outline"
            sheetTitle="Thés disponibles"
          />
          {selectedProduct ? (
            <View style={styles.qtyRow}>
              <Txt variant="small" color={colors.muted} style={{ flex: 1 }}>
                Entrepôt : {selectedProduct.stockEntrepot} · Prix {formatMoney(selectedProduct.prixUnitaire)}
              </Txt>
              <QtyStepper
                value={quantite}
                onChange={setQuantite}
                min={1}
                max={Math.max(1, Math.min(selectedProduct.stockEntrepot, 9999))}
                size="sm"
              />
            </View>
          ) : null}
          <Button
            title="Ajouter à la liste"
            icon="add-circle-outline"
            variant="soft"
            size="sm"
            disabled={!selectedProduct || selectedProduct.stockEntrepot < 1}
            onPress={addLine}
            style={{ marginTop: 9 }}
          />
        </View>

        {lines.length ? (
          <View style={{ marginTop: 6 }}>
            {lines.map((line) => (
              <View key={line.articleId} style={styles.lineItem}>
                <View style={{ flex: 1 }}>
                  <Txt variant="smallMedium" color={colors.ink} style={{ fontFamily: 'DMSans_600SemiBold' }} numberOfLines={1}>
                    {line.libelle}
                  </Txt>
                  <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                    {line.refThe} · × {line.quantite}
                  </Txt>
                </View>
                <Pressable
                  onPress={() => setLines((prev) => prev.filter((l) => l.articleId !== line.articleId))}
                  hitSlop={8}
                  accessibilityLabel={`Retirer ${line.libelle}`}
                  style={styles.removeBtn}
                >
                  <Ionicons name="trash-outline" size={15} color={colors.danger} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <Txt variant="small" color={colors.muted} style={{ marginTop: 10 }}>
            Aucun thé dans ce transfert pour l’instant.
          </Txt>
        )}

        <InlineError message={formError} style={{ marginTop: 10, marginBottom: 8 }} />
      </ScrollView>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: 10 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1.2,
    borderColor: colors.line,
    paddingHorizontal: 12,
    height: 46,
    marginVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'DMSans_400Regular',
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 8,
    ...(typeof document !== 'undefined' ? { outlineStyle: 'none' } : null),
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 11,
    marginBottom: 9,
    ...shadow.soft,
  },
  thumb: { width: 56, height: 56 },
  stockLine: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 },
  distHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 9,
    marginBottom: 5,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  distLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  addBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.cream,
    borderWidth: 1,
    borderColor: colors.line,
  },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 9 },
  lineItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  removeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
