import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ChipsRow } from '../../components/Controls';
import { Card } from '../../components/Card';
import { EmptyState, ErrorState, Loader, Notice } from '../../components/Feedback';
import Input from '../../components/Input';
import Screen, { AppHeader } from '../../components/Screen';
import Txt from '../../components/Txt';
import { useApi } from '../../hooks/useApi';
import { api, errorMessage } from '../../lib/api';
import { normalizeText } from '../../lib/format';
import { colors } from '../../theme';

const ALL_SECTORS = 'all';

export default function DistributorSectorsScreen({ navigation }) {
  const [sectorId, setSectorId] = useState(ALL_SECTORS);
  const [search, setSearch] = useState('');
  const { data, loading, refreshing, error, refresh, reload } = useApi(
    () => api.get('/distributor/route').then((res) => res.data),
    [],
  );
  const sectors = data?.secteurs || [];
  const clients = data?.clients || [];
  const sectorOptions = useMemo(
    () => [
      { value: ALL_SECTORS, label: 'Tous', count: clients.length, icon: 'grid-outline' },
      ...sectors.map((sector) => ({
        value: String(sector.sctId),
        label: sector.libelle,
        count: sector.nombreClients,
        icon: 'location-outline',
      })),
    ],
    [clients.length, sectors],
  );
  const filteredClients = useMemo(() => {
    const query = normalizeText(search);
    return clients.filter((client) => {
      if (sectorId !== ALL_SECTORS && String(client.secteurId) !== sectorId) return false;
      if (!query) return true;
      return normalizeText(
        [client.nomCommerce, client.nomComplet, client.telephone, client.secteurLibelle, client.ville]
          .filter(Boolean)
          .join(' '),
      ).includes(query);
    });
  }, [clients, sectorId, search]);

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<AppHeader brand title="Secteurs" subtitle="Votre zone de tournée" />}
    >
      {loading && !data ? <Loader label="Chargement des secteurs…" /> : null}
      {error && !data ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data && sectors.length === 0 ? (
        <EmptyState
          icon="map-outline"
          title="Aucun secteur affecté"
          message="Demandez à l’administrateur de vous affecter un secteur."
        />
      ) : null}
      {sectors.length > 0 ? (
        <>
          <Notice tone="cream" icon="navigate-circle-outline" style={{ marginTop: 12 }}>
            Consultez les clients rattachés aux secteurs qui vous sont affectés.
          </Notice>
          <ChipsRow
            options={sectorOptions}
            value={sectorId}
            onChange={(value) => setSectorId(String(value))}
            style={{ marginTop: 14, marginHorizontal: -20 }}
            contentStyle={{ paddingHorizontal: 20 }}
          />
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder="Rechercher un client ou un secteur…"
            icon="search-outline"
            style={{ marginTop: 14 }}
          />
          <View style={styles.listHead}>
            <Txt variant="h3">Clients de la tournée</Txt>
            <Txt variant="small" color={colors.muted}>
              {filteredClients.length}
            </Txt>
          </View>
          {filteredClients.length === 0 ? (
            <EmptyState
              icon="storefront-outline"
              title="Aucun client trouvé"
              message="Modifiez le secteur sélectionné ou votre recherche."
              compact
            />
          ) : (
            filteredClients.map((client) => (
              <Card key={client.id} style={styles.clientCard}>
                <View style={styles.clientTop}>
                  <View style={styles.clientIcon}>
                    <Ionicons name="storefront-outline" size={18} color={colors.burgundy} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt variant="semibold" numberOfLines={1}>
                      {client.nomCommerce || client.nomComplet}
                    </Txt>
                    <Txt variant="small" color={colors.muted} numberOfLines={1} style={{ marginTop: 2 }}>
                      {[client.secteurLibelle, client.ville].filter(Boolean).join(' · ') || 'Secteur non renseigné'}
                    </Txt>
                  </View>
                </View>
                {client.telephone ? (
                  <View style={styles.detailRow}>
                    <Ionicons name="call-outline" size={14} color={colors.muted} />
                    <Txt variant="small" color={colors.inkSoft}>{client.telephone}</Txt>
                  </View>
                ) : null}
                {client.adresse ? (
                  <View style={styles.detailRow}>
                    <Ionicons name="location-outline" size={14} color={colors.muted} />
                    <Txt variant="small" color={colors.inkSoft} numberOfLines={2} style={{ flex: 1 }}>
                      {client.adresse}
                    </Txt>
                  </View>
                ) : null}
                <View style={styles.footerRow}>
                  <Txt variant="small" color={colors.muted}>
                    {client.nombreCommandes || 0} commande(s)
                  </Txt>
                  <Txt variant="smallMedium" color={colors.burgundy}>
                    {client.ordrePassage ? `Étape ${client.ordrePassage}` : ''}
                  </Txt>
                </View>
              </Card>
            ))
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 20, marginBottom: 10 },
  clientCard: { marginBottom: 10 },
  clientTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clientIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.goldPale,
  },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 9 },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
    marginTop: 10,
    paddingTop: 8,
  },
});
