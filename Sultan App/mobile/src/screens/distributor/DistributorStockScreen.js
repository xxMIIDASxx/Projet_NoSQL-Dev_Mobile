import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ChipsRow } from '../../components/Controls';
import { StatCard } from '../../components/DataDisplay';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import Input from '../../components/Input';
import ProductImage from '../../components/ProductImage';
import Screen, { AppHeader } from '../../components/Screen';
import Txt from '../../components/Txt';
import { useApi } from '../../hooks/useApi';
import { api, errorMessage } from '../../lib/api';
import { formatMoney, formatNumber, normalizeText } from '../../lib/format';
import { colors } from '../../theme';

const STOCK_FILTERS = [
  { value: 'all', label: 'Tout le stock', icon: 'cube-outline' },
  { value: 'in', label: 'Disponible', icon: 'checkmark-circle-outline' },
  { value: 'out', label: 'Épuisé', icon: 'alert-circle-outline' },
];

export default function DistributorStockScreen({ navigation }) {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const { data, loading, refreshing, error, refresh, reload } = useApi(
    () => api.get('/distributor/stock').then((res) => res.data),
    [],
  );
  const products = data?.produits || [];
  const filtered = useMemo(() => {
    const query = normalizeText(search);
    return products.filter((product) => {
      if (filter === 'in' && product.stockMobile <= 0) return false;
      if (filter === 'out' && product.stockMobile > 0) return false;
      if (!query) return true;
      return normalizeText(`${product.libelle} ${product.refThe} ${product.famille} ${product.conditionnement}`)
        .includes(query);
    });
  }, [products, filter, search]);

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<AppHeader brand title="Stock" subtitle="Stock chargé dans votre véhicule" />}
    >
      {loading && !data ? <Loader label="Chargement du stock mobile…" /> : null}
      {error && !data ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? (
        <>
          <View style={styles.stats}>
            <StatCard label="Unités" value={formatNumber(data.totalUnites, 0)} icon="cube-outline" />
            <StatCard
              label="Références"
              value={formatNumber(data.totalReferences, 0)}
              sub="Avec stock disponible"
              icon="pricetag-outline"
              variant="gold"
            />
          </View>
          <Notice tone="cream" icon="information-circle-outline" style={{ marginTop: 12 }}>
            La valeur du stock embarqué est de {formatMoney(data.valeurTotale)}.
          </Notice>
          <ChipsRow
            options={STOCK_FILTERS.map((option) => ({
              ...option,
              count: option.value === 'all'
                ? products.length
                : option.value === 'in'
                  ? products.filter((product) => product.stockMobile > 0).length
                  : products.filter((product) => product.stockMobile <= 0).length,
            }))}
            value={filter}
            onChange={setFilter}
            style={{ marginTop: 15, marginHorizontal: -20 }}
            contentStyle={{ paddingHorizontal: 20 }}
          />
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder="Rechercher un produit…"
            icon="search-outline"
            style={{ marginTop: 13 }}
          />
          <Txt variant="h3" style={{ marginTop: 20, marginBottom: 10 }}>
            Produits ({filtered.length})
          </Txt>
          {filtered.length === 0 ? (
            <EmptyState
              icon="cube-outline"
              title="Aucun produit trouvé"
              message="Essayez une autre recherche ou un autre filtre."
              compact
            />
          ) : (
            filtered.map((product) => (
              <View key={product.articleId} style={styles.product}>
                <ProductImage product={product} style={styles.image} />
                <View style={styles.productBody}>
                  <Txt variant="semibold" numberOfLines={2}>{product.libelle}</Txt>
                  <Txt variant="small" color={colors.muted} numberOfLines={1} style={{ marginTop: 2 }}>
                    {product.conditionnement} · {product.refThe}
                  </Txt>
                  <View style={styles.productFooter}>
                    <View>
                      <Txt variant="small" color={colors.muted}>Prix unitaire</Txt>
                      <Txt variant="smallMedium" color={colors.burgundy}>{formatMoney(product.prixUnitaire)}</Txt>
                    </View>
                    <View style={styles.stockCount}>
                      <Txt variant="small" color={colors.muted}>Embarqué</Txt>
                      <Txt
                        variant="smallMedium"
                        color={product.stockMobile > 0 ? colors.success : colors.danger}
                        style={{ textAlign: 'right' }}
                      >
                        {formatNumber(product.stockMobile, 0)}
                      </Txt>
                    </View>
                  </View>
                </View>
              </View>
            ))
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 10, marginTop: 14 },
  product: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 10,
    marginBottom: 9,
  },
  image: { width: 72, height: 72 },
  productBody: { flex: 1, justifyContent: 'center' },
  productFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  stockCount: { alignItems: 'flex-end' },
});
