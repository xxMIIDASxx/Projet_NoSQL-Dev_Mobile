import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Screen, { AppHeader } from '../../components/Screen';
import Input from '../../components/Input';
import { Button } from '../../components/Button';
import { Card, Divider } from '../../components/Card';
import { StatCard } from '../../components/DataDisplay';
import { ToggleChip } from '../../components/Controls';
import Badge from '../../components/Badge';
import Txt from '../../components/Txt';
import { ErrorState, InlineError, Loader, Notice } from '../../components/Feedback';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage } from '../../lib/api';
import { formatMoney, monthLabel, num } from '../../lib/format';
import { colors, radius } from '../../theme';

const FAMILIES = ['Toutes', 'Thé Vert', 'Thé à la Menthe', 'Thé Noir', 'Infusions', 'Coffrets', 'Green Tea', 'Iced Tea', 'Black Tea', 'Packs & Extras'];

export default function AdminCommissionEditorScreen({ navigation, route }) {
  const { vdrid, nom, month } = route.params || {};
  const toast = useToast();
  const [amounts, setAmounts] = useState({});
  const [famille, setFamille] = useState('Toutes');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);

  const { data, loading: fetching, error: fetchError, reload } = useApi(
    () => api.get(`/admin/commissions?vdrid=${encodeURIComponent(vdrid)}&month=${month}`).then((res) => res.data),
    [vdrid, month],
  );

  const grille = useMemo(() => (Array.isArray(data?.grille) ? data.grille : []), [data]);

  useEffect(() => {
    if (!data?.grille) return;
    const next = {};
    data.grille.forEach((g) => {
      next[g.articleId] = g.montant ? String(g.montant) : '';
    });
    setAmounts(next);
    setDirty(false);
  }, [data]);

  const families = useMemo(() => {
    const present = [...new Set(grille.map((g) => g.famille))];
    return FAMILIES.filter((f) => f === 'Toutes' || present.includes(f));
  }, [grille]);

  const visible = useMemo(
    () => (famille === 'Toutes' ? grille : grille.filter((g) => g.famille === famille)),
    [grille, famille],
  );

  const setAmount = (articleId, value) => {
    setAmounts((prev) => ({ ...prev, [articleId]: value.replace(/[^0-9.,]/g, '') }));
    setDirty(true);
    if (error) setError('');
  };

  const totalGrille = useMemo(
    () =>
      grille.reduce((sum, g) => {
        const v = num(amounts[g.articleId]);
        return sum + (Number.isFinite(v) && v > 0 ? v : 0);
      }, 0),
    [grille, amounts],
  );

  const save = async () => {
    setError('');
    const items = [];
    for (const g of grille) {
      const raw = amounts[g.articleId];
      if (raw === undefined || String(raw).trim() === '') continue;
      const value = num(raw);
      if (!Number.isFinite(value) || value < 0) {
        setError(`Montant invalide pour « ${g.libelle} ».`);
        return;
      }
      if (value > 0) items.push({ articleId: g.articleId, montant: value });
    }
    setLoading(true);
    try {
      const res = await api.put(`/admin/commissions/${vdrid}`, { items });
      toast.success(res.message || 'Grille de commissions enregistrée.');
      setDirty(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen
      keyboard
      header={
        <AppHeader
          title="Grille de commissions"
          subtitle={`${nom || vdrid} · ${monthLabel(month)}`}
          onBack={navigation.goBack}
        />
      }
      footer={
        <Button
          title={loading ? 'Enregistrement…' : dirty ? 'Enregistrer la grille *' : 'Enregistrer la grille'}
          icon="save-outline"
          size="lg"
          loading={loading}
          onPress={save}
        />
      }
    >
      {fetching && !data ? (
        <Loader label="Chargement de la grille…" />
      ) : fetchError && !data ? (
        <ErrorState message={errorMessage(fetchError)} onRetry={reload} />
      ) : (
        <>
          <View style={styles.kpiRow}>
            <StatCard
              label="CA du mois"
              value={formatMoney(data?.chiffreAffairesMois || 0, { decimals: 0 })}
              sub={`${data?.nombreLivraisons || 0} livraison(s)`}
              icon="trending-up-outline"
              variant="gold"
            />
            <StatCard
              label="Commission du mois"
              value={formatMoney(data?.commissionsMensuelles || 0, { decimals: 0 })}
              sub={`Cumul : ${formatMoney(data?.commissionTotale || 0, { decimals: 0 })}`}
              icon="cash-outline"
            />
          </View>

          <Card style={{ marginTop: 12 }}>
            <Txt variant="h3">Montants par unité livrée</Txt>
            <Txt variant="small" color={colors.muted} style={{ marginTop: 3 }}>
              Saisissez la commission en DH versée au distributeur pour chaque unité livrée de ce thé. Laissez vide ou 0
              pour aucune commission.
            </Txt>
            <View style={styles.totalRow}>
              <Txt variant="small" color={colors.inkSoft}>
                Somme des montants unitaires de la grille
              </Txt>
              <Badge label={formatMoney(totalGrille)} tone="gold" size="sm" />
            </View>
          </Card>

          <View style={styles.chips}>
            {families.map((f) => (
              <ToggleChip
                key={f}
                label={f}
                selected={famille === f}
                onPress={() => setFamille(f)}
                style={{ flexGrow: 0 }}
              />
            ))}
          </View>

          {visible.length === 0 ? (
            <Notice tone="cream" style={{ marginTop: 8 }}>
              Aucun thé dans cette famille.
            </Notice>
          ) : (
            visible.map((g) => (
              <View key={g.articleId} style={styles.item}>
                <View style={{ flex: 1 }}>
                  <Txt variant="semibold" numberOfLines={2} style={{ lineHeight: 19 }}>
                    {g.libelle}
                  </Txt>
                  <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5, marginTop: 2 }}>
                    {g.famille} · {g.refThe} · Prix {formatMoney(g.prixUnitaire)}
                  </Txt>
                  {!g.actif ? <Badge label="Archivé" tone="muted" size="sm" style={{ marginTop: 5 }} /> : null}
                </View>
                <View style={{ width: 112 }}>
                  <Input
                    value={amounts[g.articleId] ?? ''}
                    onChangeText={(v) => setAmount(g.articleId, v)}
                    placeholder="0"
                    keyboardType="decimal-pad"
                    inputStyle={{ textAlign: 'right', fontFamily: 'DMSans_700Bold' }}
                    containerStyle={{ minHeight: 42 }}
                    right={<Txt variant="small" color={colors.muted}>DH</Txt>}
                  />
                </View>
              </View>
            ))
          )}

          <InlineError message={error} style={{ marginTop: 12 }} />
          <Notice tone="cream" icon="information-circle-outline" style={{ marginTop: 12 }}>
            L’enregistrement remplace toute la grille de ce distributeur (toutes familles confondues). Les commissions
            déjà acquises sur les livraisons passées sont recalculées avec la nouvelle grille.
          </Notice>
          <Divider style={{ marginTop: 14 }} />
          <View style={{ height: 12 }} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: 10 },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 12, marginBottom: 4 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 8,
  },
});
