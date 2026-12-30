import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Screen, { AppHeader } from '../../components/Screen';
import Input from '../../components/Input';
import { IconButton, Button } from '../../components/Button';
import { ChipsRow } from '../../components/Controls';
import ProductImage from '../../components/ProductImage';
import Badge from '../../components/Badge';
import Txt from '../../components/Txt';
import { ConfirmModal } from '../../components/Dialogs';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage } from '../../lib/api';
import { formatMoney, formatNumber, normalizeText } from '../../lib/format';
import { colors, radius, shadow } from '../../theme';

export default function AdminCatalogScreen({ navigation }) {
  const { snapshot } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('TOUS');
  const [toArchive, setToArchive] = useState(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, refreshing, error, refresh, reload, setData } = useApi(
    () => api.get('/admin/products').then((res) => res.data),
    [],
    { fallback: async () => snapshot?.produits || null },
  );
  useReloadOnFocus(reload);

  const products = useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const chips = useMemo(() => {
    const familles = [...new Set(products.map((p) => p.famille))].sort();
    return [
      { value: 'TOUS', label: 'Tous', count: products.length },
      { value: 'ACTIFS', label: 'Actifs', count: products.filter((p) => p.actif).length },
      { value: 'ARCHIVES', label: 'Archivés', count: products.filter((p) => !p.actif).length },
      ...familles.map((f) => ({ value: `F:${f}`, label: f, count: products.filter((p) => p.famille === f).length })),
    ];
  }, [products]);

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return products.filter((p) => {
      if (filter === 'ACTIFS' && !p.actif) return false;
      if (filter === 'ARCHIVES' && p.actif) return false;
      if (filter.startsWith('F:') && p.famille !== filter.slice(2)) return false;
      if (!q) return true;
      return normalizeText(`${p.libelle} ${p.refThe} ${p.famille} ${p.origine || ''}`).includes(q);
    });
  }, [products, filter, search]);

  const archive = async () => {
    if (!toArchive) return;
    setBusy(true);
    try {
      const res = await api.del(`/admin/products/${toArchive.id}`);
      setData((prev) => (Array.isArray(prev) ? prev.map((p) => (p.id === toArchive.id ? { ...p, actif: false } : p)) : prev));
      toast.success(res.message || 'Produit désactivé (archivé).');
      setToArchive(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={
        <AppHeader
          brand
          title="Catalogue"
          subtitle="Thés, prix & disponibilités"
          right={
            <IconButton
              icon="add"
              variant="primary"
              size={40}
              onPress={() => navigation.navigate('ProductForm', {})}
              accessibilityLabel="Ajouter un thé"
            />
          }
        />
      }
    >
      <Input
        value={search}
        onChangeText={setSearch}
        placeholder="Rechercher un thé, une référence…"
        icon="search-outline"
        right={
          search ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityLabel="Effacer la recherche">
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null
        }
      />
      <ChipsRow options={chips} value={filter} onChange={setFilter} style={{ marginTop: 10, marginBottom: 6 }} />

      {loading && !products.length ? (
        <Loader label="Chargement du catalogue…" />
      ) : error && !products.length ? (
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="leaf-outline"
          title={products.length === 0 ? 'Catalogue vide' : 'Aucun résultat'}
          message={products.length === 0 ? 'Ajoutez votre premier thé pour ouvrir la boutique.' : 'Essayez une autre recherche ou un autre filtre.'}
          actionLabel={products.length === 0 ? 'Ajouter un thé' : 'Réinitialiser'}
          onAction={products.length === 0 ? () => navigation.navigate('ProductForm', {}) : () => { setSearch(''); setFilter('TOUS'); }}
        />
      ) : (
        <>
          <Txt variant="small" color={colors.muted} style={{ marginVertical: 8 }}>
            {filtered.length} produit{filtered.length > 1 ? 's' : ''} · les prix sont TTC
          </Txt>
          {filtered.map((p) => (
            <View key={p.id} style={styles.card}>
              <Pressable
                style={styles.main}
                onPress={() => navigation.navigate('ProductForm', { product: p })}
                accessibilityRole="button"
                accessibilityLabel={`Modifier ${p.libelle}`}
              >
                <ProductImage product={p} style={styles.thumb} rounded={radius.md} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Txt variant="caption" color={colors.goldDeep} style={{ fontSize: 9.5, flex: 1 }} numberOfLines={1}>
                      {p.famille} · {p.refThe}
                    </Txt>
                    <Badge label={p.actif ? 'Actif' : 'Archivé'} tone={p.actif ? 'success' : 'muted'} size="sm" />
                  </View>
                  <Txt variant="title" numberOfLines={2} style={{ marginTop: 2 }}>
                    {p.libelle}
                  </Txt>
                  <Txt variant="small" color={colors.muted} style={{ marginTop: 2, fontSize: 11.5 }}>
                    {p.conditionnement}
                    {p.poidsGrammes ? ` · ${p.poidsGrammes} g` : ''}
                  </Txt>
                  <View style={styles.priceRow}>
                    <Txt variant="price" style={{ fontSize: 17 }}>
                      {formatMoney(p.prixUnitaire)}
                    </Txt>
                    <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
                      TTC · TVA {formatNumber(p.tva, 0)} %
                    </Txt>
                  </View>
                </View>
              </Pressable>
              <View style={styles.footer}>
                <View style={styles.stockPill}>
                  <Ionicons name="cube-outline" size={13} color={p.stockEntrepot > 15 ? colors.inkSoft : colors.warn} />
                  <Txt style={styles.stockText} color={p.stockEntrepot > 15 ? colors.inkSoft : colors.warn}>
                    Entrepôt : {formatNumber(p.stockEntrepot, 0)}
                  </Txt>
                </View>
                <Button
                  title="Modifier"
                  icon="create-outline"
                  variant="soft"
                  size="sm"
                  fullWidth={false}
                  onPress={() => navigation.navigate('ProductForm', { product: p })}
                  style={{ flex: 1 }}
                />
                {p.actif ? (
                  <Button
                    title="Archiver"
                    icon="archive-outline"
                    variant="dangerSoft"
                    size="sm"
                    fullWidth={false}
                    onPress={() => setToArchive(p)}
                    style={{ flex: 1 }}
                  />
                ) : null}
              </View>
            </View>
          ))}
          <Notice tone="cream" style={{ marginTop: 10 }}>
            Le stock entrepôt n’est jamais modifié directement : il évolue via les transferts vers les distributeurs
            (onglet Stock) et les commandes clients.
          </Notice>
        </>
      )}

      <ConfirmModal
        visible={Boolean(toArchive)}
        title="Archiver ce thé ?"
        message={
          toArchive
            ? `« ${toArchive.libelle} » ne sera plus proposé aux clients. L’historique des commandes est conservé.`
            : ''
        }
        confirmLabel="Archiver"
        tone="danger"
        loading={busy}
        onConfirm={archive}
        onCancel={() => setToArchive(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 12,
    overflow: 'hidden',
    ...shadow.soft,
  },
  main: { flexDirection: 'row', gap: 11, padding: 12 },
  thumb: { width: 82, height: 82 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginTop: 4 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  stockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.cream,
  },
  stockText: { fontFamily: 'DMSans_600SemiBold', fontSize: 11.5 },
});
