import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Screen, { AppHeader } from '../../components/Screen';
import Input from '../../components/Input';
import { IconButton } from '../../components/Button';
import { ChipsRow } from '../../components/Controls';
import ProductCard from '../../components/ProductCard';
import Txt from '../../components/Txt';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { useApi } from '../../hooks/useApi';
import { useReloadOnFocus } from '../../hooks/useReloadOnFocus';
import { api, errorMessage } from '../../lib/api';
import { FAMILLE_META, formatNumber, normalizeText } from '../../lib/format';
import { colors, MAX_CONTENT, radius, shadow } from '../../theme';

const ALL = 'Toutes';

export default function CatalogueScreen({ navigation }) {
  const { user, snapshot } = useAuth();
  const { add, count } = useCart();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const [search, setSearch] = useState('');
  const [famille, setFamille] = useState(ALL);

  const { data, loading, refreshing, error, fromCache, refresh, reload } = useApi(
    () => api.get('/products').then((res) => res.data),
    [],
    {
      fallback: async () => {
        const cached = snapshot?.catalogue;
        return Array.isArray(cached) && cached.length ? cached : null;
      },
    },
  );
  useReloadOnFocus(reload);

  const products = useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const counts = useMemo(() => {
    const map = { [ALL]: products.length };
    products.forEach((p) => {
      map[p.famille] = (map[p.famille] || 0) + 1;
    });
    return map;
  }, [products]);

  const familles = useMemo(() => {
    const present = [...new Set(products.map((p) => p.famille))];
    return present.sort((a, b) => {
      const order = [
        'Thé Vert', 'Green Tea', 'Thé à la Menthe', 'Thé Noir', 'Black Tea',
        'Infusions', 'Iced Tea', 'Coffrets', 'Packs & Extras',
      ];
      return order.indexOf(a) - order.indexOf(b);
    });
  }, [products]);

  const chips = useMemo(
    () => [
      { value: ALL, label: 'Tous les thés', icon: 'grid-outline', count: counts[ALL] || 0 },
      ...familles.map((f) => ({
        value: f,
        label: f.replace('Thé à la Menthe', 'Menthe').replace('Thé ', ''),
        icon: FAMILLE_META[f]?.icon || 'leaf-outline',
        count: counts[f] || 0,
      })),
    ],
    [familles, counts],
  );

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return products.filter((p) => {
      if (famille !== ALL && p.famille !== famille) return false;
      if (!q) return true;
      const haystack = normalizeText(
        [p.libelle, p.refThe, p.famille, p.origine, p.conditionnement, p.fiche?.accroche, ...(p.fiche?.tags || [])]
          .filter(Boolean)
          .join(' '),
      );
      return haystack.includes(q);
    });
  }, [products, famille, search]);

  const contentWidth = Math.min(width, MAX_CONTENT + 60) - 40;
  const cardWidth = Math.floor((contentWidth - 12) / 2);
  const firstName = (user?.nomComplet || '').trim().split(' ')[0] || 'à vous';

  const openProduct = (product) => navigation.navigate('ProductDetail', { id: product.id, product });

  const handleAdd = (product) => {
    const accepted = add(product, 1);
    if (accepted) toast.success(`${product.libelle} ajouté au panier.`, 2200);
  };

  const resetFilters = () => {
    setSearch('');
    setFamille(ALL);
  };

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={
        <AppHeader
          brand
          title="Sultan Tea"
          subtitle={`Bonjour ${firstName}, que dégustez-vous aujourd’hui ?`}
          right={
            <Pressable
              onPress={() => navigation.navigate('ClientCart')}
              accessibilityRole="button"
              accessibilityLabel={`Panier, ${count} article(s)`}
              style={styles.cartBtn}
            >
              <Ionicons name="bag-handle-outline" size={21} color={colors.burgundy} />
              {count > 0 ? (
                <View style={styles.cartBadge}>
                  <Txt style={styles.cartBadgeText}>{count > 99 ? '99+' : count}</Txt>
                </View>
              ) : null}
            </Pressable>
          }
        />
      }
    >
      <LinearGradient colors={['#7A1220', '#5A0911', '#31050A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroRing1} />
        <View style={styles.heroRing2} />
        <View style={styles.heroDiamond}>
          <Ionicons name="diamond" size={10} color={colors.gold} />
        </View>
        <Txt variant="caption" color={colors.goldLight} style={{ letterSpacing: 2 }}>
          Maison de thé depuis 1974
        </Txt>
        <Txt style={styles.heroTitle}>L’art du thé,{'\n'}signé Sultan.</Txt>
        <Txt variant="small" color={colors.goldPale} style={{ marginTop: 8, lineHeight: 19, maxWidth: 280 }}>
          Thés fins, infusions et packs d’exception, livrés par nos distributeurs dans tout le Royaume.
        </Txt>
        <Pressable
          onPress={() => setFamille(famille === 'Packs & Extras' ? ALL : 'Packs & Extras')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.heroCta, pressed && { opacity: 0.8 }]}
        >
          <Txt style={{ fontFamily: 'DMSans_700Bold', fontSize: 12.5, color: colors.burgundyDeep }}>
            {famille === 'Packs & Extras' ? 'Voir tous les thés' : 'Découvrir les packs'}
          </Txt>
          <Ionicons name={famille === 'Packs & Extras' ? 'arrow-back' : 'arrow-forward'} size={14} color={colors.burgundyDeep} />
        </Pressable>
      </LinearGradient>

      {fromCache ? (
        <Notice tone="cream" icon="cloud-offline-outline" style={{ marginTop: 14 }}>
          Catalogue hors-ligne : dernières données enregistrées sur cet appareil.
        </Notice>
      ) : null}

      <View style={{ marginTop: 16 }}>
        <Input
          value={search}
          onChangeText={setSearch}
          placeholder="Rechercher un thé, une origine, un arôme…"
          icon="search-outline"
          returnKeyType="search"
          autoCapitalize="none"
          right={
            search ? (
              <Pressable onPress={() => setSearch('')} hitSlop={10} accessibilityLabel="Effacer la recherche">
                <Ionicons name="close-circle" size={19} color={colors.muted} />
              </Pressable>
            ) : null
          }
        />
      </View>

      <ChipsRow
        options={chips}
        value={famille}
        onChange={setFamille}
        style={{ marginTop: 12, marginHorizontal: -20 }}
        contentStyle={{ paddingHorizontal: 20 }}
      />

      {loading && !products.length ? (
        <Loader label="Ouverture de notre cave à thés…" />
      ) : error && !products.length ? (
        <ErrorState message={errorMessage(error)} onRetry={reload} />
      ) : (
        <>
          <View style={styles.sectionTop}>
            <Txt variant="h3">{famille === ALL ? 'Notre collection' : famille}</Txt>
            <Txt variant="small" color={colors.muted}>
              {formatNumber(filtered.length, 0)} {filtered.length > 1 ? 'thés' : 'thé'}
            </Txt>
          </View>

          {filtered.length === 0 ? (
            <EmptyState
              icon="search-outline"
              title="Aucun thé trouvé"
              message="Essayez un autre mot-clé ou explorez toutes nos familles de thés."
              actionLabel="Réinitialiser les filtres"
              onAction={resetFilters}
            />
          ) : (
            <View style={styles.grid}>
              {filtered.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  width={cardWidth}
                  onPress={() => openProduct(product)}
                  onAdd={() => handleAdd(product)}
                />
              ))}
            </View>
          )}

          <View style={styles.footerNote}>
            <Ionicons name="leaf-outline" size={15} color={colors.goldDeep} />
            <Txt variant="small" color={colors.muted} style={{ flex: 1, fontSize: 11.5, lineHeight: 16 }}>
              Tous nos thés sont disponibles dans la limite des stocks de l’entrepôt. Votre commande est
              enregistrée instantanément et transmise à votre distributeur.
            </Txt>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cartBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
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
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: colors.gold,
    borderWidth: 1.5,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadgeText: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 10,
    lineHeight: 12,
    color: colors.burgundyDeep,
  },
  hero: {
    borderRadius: radius.xl,
    paddingVertical: 22,
    paddingHorizontal: 20,
    overflow: 'hidden',
    ...shadow.float,
  },
  heroRing1: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    borderWidth: 1,
    borderColor: 'rgba(231, 200, 115, 0.22)',
    right: -70,
    top: -80,
  },
  heroRing2: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 1,
    borderColor: 'rgba(231, 200, 115, 0.16)',
    right: -10,
    bottom: -70,
  },
  heroDiamond: {
    position: 'absolute',
    top: 22,
    right: 24,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'rgba(231, 200, 115, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 30,
    lineHeight: 35,
    color: colors.cream,
    marginTop: 8,
    letterSpacing: -0.2,
  },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.goldLight,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 999,
    marginTop: 15,
  },
  sectionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 12,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
});
