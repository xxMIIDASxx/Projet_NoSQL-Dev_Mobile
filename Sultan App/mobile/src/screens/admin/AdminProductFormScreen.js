import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Screen, { AppHeader } from '../../components/Screen';
import Input from '../../components/Input';
import Select from '../../components/Select';
import { Button } from '../../components/Button';
import { Card, Divider } from '../../components/Card';
import { SwitchRow, ToggleChip } from '../../components/Controls';
import { ConfirmModal } from '../../components/Dialogs';
import { InlineError, Notice } from '../../components/Feedback';
import Txt from '../../components/Txt';
import ProductImage from '../../components/ProductImage';
import { useToast } from '../../context/ToastContext';
import { api, errorMessage } from '../../lib/api';
import { num, splitList } from '../../lib/format';
import { colors } from '../../theme';

const FAMILLES = [
  'Thé Vert', 'Thé à la Menthe', 'Thé Noir', 'Infusions', 'Coffrets',
  'Green Tea', 'Iced Tea', 'Black Tea', 'Packs & Extras',
];

export default function AdminProductFormScreen({ navigation, route }) {
  const existing = route.params?.product || null;
  const editing = Boolean(existing?.id);
  const toast = useToast();
  const fiche = existing?.fiche || {};

  const [refThe, setRefThe] = useState(existing?.refThe || '');
  const [libelle, setLibelle] = useState(existing?.libelle || '');
  const [famille, setFamille] = useState(existing?.famille || 'Thé Vert');
  const [origine, setOrigine] = useState(existing?.origine || '');
  const [conditionnement, setConditionnement] = useState(existing?.conditionnement || '');
  const [poidsGrammes, setPoidsGrammes] = useState(existing?.poidsGrammes ? String(existing.poidsGrammes) : '');
  const [prixUnitaire, setPrixUnitaire] = useState(existing?.prixUnitaire !== undefined ? String(existing.prixUnitaire) : '');
  const [tva, setTva] = useState(existing?.tva !== undefined ? String(existing.tva) : '10');
  const [stockEntrepot, setStockEntrepot] = useState(existing?.stockEntrepot !== undefined ? String(existing.stockEntrepot) : '0');
  const [actif, setActif] = useState(existing?.actif ?? true);

  const [accroche, setAccroche] = useState(fiche.accroche || '');
  const [histoire, setHistoire] = useState(fiche.histoire || '');
  const [terroir, setTerroir] = useState(fiche.terroir || '');
  const [notes, setNotes] = useState((fiche.notesDegustation || []).join(', '));
  const [intensite, setIntensite] = useState(fiche.intensite ? Number(fiche.intensite) : 0);
  const [temperature, setTemperature] = useState(fiche.temperatureInfusion ? String(fiche.temperatureInfusion) : '');
  const [tempsInfusion, setTempsInfusion] = useState(fiche.tempsInfusion || '');
  const [bienfaits, setBienfaits] = useState((fiche.bienfaits || []).join(', '));
  const [conseils, setConseils] = useState((fiche.conseils || []).join('\n'));
  const [conservation, setConservation] = useState(fiche.conservation || '');
  const [tags, setTags] = useState((fiche.tags || []).join(', '));

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const submit = async () => {
    setError('');
    const price = num(prixUnitaire);
    const vat = num(tva);
    if (refThe.trim().length < 2) return setError('La référence thé est obligatoire (2 caractères minimum).');
    if (libelle.trim().length < 2) return setError('Le libellé est obligatoire.');
    if (conditionnement.trim().length < 2) return setError('Le conditionnement est obligatoire (ex. Boîte 100 g).');
    if (!Number.isFinite(price) || price < 0) return setError('Le prix unitaire TTC doit être un nombre positif.');
    if (!Number.isFinite(vat) || vat < 0 || vat > 100) return setError('La TVA doit être comprise entre 0 et 100 %.');

    const payload = {
      refThe: refThe.trim(),
      libelle: libelle.trim(),
      famille,
      origine: origine.trim() || null,
      conditionnement: conditionnement.trim(),
      poidsGrammes: poidsGrammes.trim() ? Math.round(num(poidsGrammes)) : null,
      prixUnitaire: price,
      tva: vat,
      actif,
      fiche: {
        accroche: accroche.trim(),
        histoire: histoire.trim(),
        terroir: terroir.trim(),
        notesDegustation: splitList(notes),
        ...(intensite > 0 ? { intensite } : {}),
        ...(temperature.trim() && Number.isFinite(num(temperature)) ? { temperatureInfusion: Math.round(num(temperature)) } : {}),
        tempsInfusion: tempsInfusion.trim(),
        bienfaits: splitList(bienfaits),
        conseils: splitList(conseils),
        conservation: conservation.trim(),
        tags: splitList(tags),
      },
    };

    if (!editing) {
      const stock = Math.round(num(stockEntrepot));
      if (!Number.isFinite(stock) || stock < 0) return setError('Le stock initial doit être un entier positif.');
      payload.stockEntrepot = stock;
    }

    setLoading(true);
    try {
      const res = editing
        ? await api.put(`/admin/products/${existing.id}`, payload)
        : await api.post('/admin/products', payload);
      toast.success(res.message || 'Produit enregistré.');
      navigation.goBack();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const archive = async () => {
    setArchiving(true);
    try {
      const res = await api.del(`/admin/products/${existing.id}`);
      toast.success(res.message || 'Produit désactivé (archivé).');
      setConfirmArchive(false);
      navigation.goBack();
    } catch (err) {
      setConfirmArchive(false);
      setError(errorMessage(err));
    } finally {
      setArchiving(false);
    }
  };

  return (
    <Screen
      keyboard
      header={
        <AppHeader
          title={editing ? 'Modifier le thé' : 'Nouveau thé'}
          subtitle={editing ? existing.refThe : 'Ajouter au catalogue'}
          onBack={navigation.goBack}
        />
      }
      footer={
        <Button
          title={editing ? 'Enregistrer les modifications' : 'Créer le thé'}
          icon="checkmark-circle-outline"
          size="lg"
          loading={loading}
          onPress={submit}
        />
      }
    >
      {editing ? (
        <Card style={{ marginTop: 8, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <ProductImage product={existing} style={{ width: 66, height: 66 }} rounded={14} />
          <View style={{ flex: 1 }}>
            <Txt variant="caption" color={colors.goldDeep}>
              Aperçu client
            </Txt>
            <Txt variant="semibold" numberOfLines={2} style={{ marginTop: 2 }}>
              {existing.libelle}
            </Txt>
            <Txt variant="small" color={colors.muted} style={{ fontSize: 11.5 }}>
              Stock entrepôt actuel : {existing.stockEntrepot} · modifiable via transferts
            </Txt>
          </View>
        </Card>
      ) : null}

      <Card style={{ marginTop: 12 }}>
        <Txt variant="h3" style={{ marginBottom: 12 }}>
          Informations produit
        </Txt>
        <Input label="Référence thé *" value={refThe} onChangeText={setRefThe} placeholder="Ex. THE-TUR-100" icon="barcode-outline" autoCapitalize="characters" />
        <Input label="Libellé *" value={libelle} onChangeText={setLibelle} placeholder="Ex. Thé Vert Gunpowder" icon="leaf-outline" autoCapitalize="sentences" style={{ marginTop: 12 }} />
        <Select
          label="Famille *"
          value={famille}
          options={FAMILLES.map((f) => ({ value: f, label: f }))}
          onChange={setFamille}
          icon="grid-outline"
          style={{ marginTop: 12 }}
        />
        <Input label="Origine" value={origine} onChangeText={setOrigine} placeholder="Ex. Chine · Zhejiang" icon="earth-outline" style={{ marginTop: 12 }} />
        <Input label="Conditionnement *" value={conditionnement} onChangeText={setConditionnement} placeholder="Ex. Boîte métal 100 g" icon="cube-outline" style={{ marginTop: 12 }} />
        <View style={styles.row}>
          <Input label="Poids (g)" value={poidsGrammes} onChangeText={setPoidsGrammes} keyboardType="number-pad" placeholder="100" style={{ flex: 1 }} />
          <Input label="TVA (%)" value={tva} onChangeText={setTva} keyboardType="decimal-pad" placeholder="10" style={{ flex: 1 }} />
        </View>
        <View style={styles.row}>
          <Input label="Prix unitaire TTC (DH) *" value={prixUnitaire} onChangeText={setPrixUnitaire} keyboardType="decimal-pad" placeholder="89" style={{ flex: 1.3 }} />
          {!editing ? (
            <Input label="Stock initial" value={stockEntrepot} onChangeText={setStockEntrepot} keyboardType="number-pad" placeholder="0" style={{ flex: 1 }} />
          ) : null}
        </View>
        <View style={{ marginTop: 10 }}>
          <SwitchRow
            label="Produit actif"
            description="Visible dans le catalogue client et commandable"
            value={actif}
            onValueChange={setActif}
          />
        </View>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Txt variant="h3">Fiche dégustation (MongoDB)</Txt>
        <Txt variant="small" color={colors.muted} style={{ marginTop: 2, marginBottom: 12 }}>
          Contenu enrichi affiché sur la fiche produit mobile.
        </Txt>
        <Input label="Accroche" value={accroche} onChangeText={setAccroche} placeholder="Une phrase qui donne envie…" icon="sparkles-outline" multiline maxLength={240} />
        <Input label="Histoire & origine" value={histoire} onChangeText={setHistoire} placeholder="Récit du thé, terroir, savoir-faire…" multiline style={{ marginTop: 12 }} />
        <Input label="Terroir" value={terroir} onChangeText={setTerroir} placeholder="Ex. Hauts plateaux du Zhejiang" icon="sunny-outline" style={{ marginTop: 12 }} />
        <Input label="Notes de dégustation" value={notes} onChangeText={setNotes} placeholder="Séparées par des virgules : Végétal, Grillé, Doux" style={{ marginTop: 12 }} />
        <Txt variant="label" style={{ marginTop: 12, marginBottom: 6 }}>
          Intensité (1 à 5)
        </Txt>
        <View style={styles.chips}>
          {[1, 2, 3, 4, 5].map((n) => (
            <ToggleChip
              key={n}
              label={String(n)}
              selected={intensite === n}
              onPress={() => setIntensite(intensite === n ? 0 : n)}
              style={{ flexGrow: 0, minWidth: 54 }}
            />
          ))}
        </View>
        <View style={styles.row}>
          <Input label="Température (°C)" value={temperature} onChangeText={setTemperature} keyboardType="number-pad" placeholder="75" style={{ flex: 1 }} />
          <Input label="Temps d’infusion" value={tempsInfusion} onChangeText={setTempsInfusion} placeholder="3 min" style={{ flex: 1 }} />
        </View>
        <Input label="Bienfaits" value={bienfaits} onChangeText={setBienfaits} placeholder="Séparés par des virgules : Antioxydants, Digestion" style={{ marginTop: 12 }} />
        <Input label="Conseils de préparation" value={conseils} onChangeText={setConseils} placeholder="Un conseil par ligne" multiline style={{ marginTop: 12 }} />
        <Input label="Conservation" value={conservation} onChangeText={setConservation} placeholder="Ex. Au sec, à l’abri de la lumière" icon="file-tray-outline" style={{ marginTop: 12 }} />
        <Input label="Tags" value={tags} onChangeText={setTags} placeholder="Séparés par des virgules : bio, matin, classique" style={{ marginTop: 12 }} />
      </Card>

      <InlineError message={error} style={{ marginTop: 14 }} />

      {editing && existing.actif ? (
        <>
          <Divider style={{ marginVertical: 18 }} />
          <Button
            title="Archiver ce produit"
            icon="archive-outline"
            variant="dangerSoft"
            onPress={() => setConfirmArchive(true)}
          />
          <Txt variant="small" color={colors.muted} align="center" style={{ marginTop: 8, fontSize: 11.5 }}>
            Un produit archivé reste visible dans l’historique mais disparaît du catalogue.
          </Txt>
        </>
      ) : null}
      {editing && !existing.actif ? (
        <Notice tone="warn" style={{ marginTop: 14 }}>
          Ce produit est archivé. Activez-le puis enregistrez pour le remettre en vente.
        </Notice>
      ) : null}
      <View style={{ height: 14 }} />

      <ConfirmModal
        visible={confirmArchive}
        title="Archiver ce thé ?"
        message={`« ${existing?.libelle || ''} » ne sera plus proposé aux clients.`}
        confirmLabel="Archiver"
        tone="danger"
        loading={archiving}
        onConfirm={archive}
        onCancel={() => setConfirmArchive(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginTop: 12, alignItems: 'flex-start' },
  chips: { flexDirection: 'row', gap: 8, marginBottom: 2 },
});
