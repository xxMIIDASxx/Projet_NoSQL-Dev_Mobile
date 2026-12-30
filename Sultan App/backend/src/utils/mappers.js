import { round2, toNumber } from './helpers.js';

export function mapUtilisateur(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    nomComplet: row.nom_complet,
    telephone: row.telephone,
    actif: Boolean(row.actif),
    zoneId: row.zone_id ?? null,
    dateCreation: row.date_creation,
    derniereConnexion: row.derniere_connexion ?? null,
  };
}

export function mapZone(row) {
  return {
    id: row.id,
    nom: row.nom,
    dateCreation: row.date_creation,
  };
}

export function mapSecteur(row) {
  return {
    sctId: row.sct_id,
    libelle: row.libelle,
    ville: row.ville,
    zoneId: row.zone_id,
    ...(row.zone_nom !== undefined ? { zoneNom: row.zone_nom } : {}),
  };
}

export function mapClient(row) {
  return {
    id: row.id,
    userId: row.user_id,
    nomCommerce: row.nom_commerce,
    adresse: row.adresse,
    secteurId: row.secteur_id ?? null,
    plafondCredit: toNumber(row.plafond_credit),
    ...(row.secteur_libelle !== undefined ? { secteurLibelle: row.secteur_libelle } : {}),
    ...(row.ville !== undefined ? { ville: row.ville } : {}),
    ...(row.zone_nom !== undefined ? { zoneNom: row.zone_nom } : {}),
  };
}

export function mapDistributeur(row) {
  return {
    vdrid: row.vdrid,
    userId: row.user_id,
    nom: row.nom,
    prenom: row.prenom,
    telephone: row.telephone,
    matriculeVehicule: row.matricule_vehicule,
    objectifMensuel: toNumber(row.objectif_mensuel),
    plafondCredit: toNumber(row.plafond_credit),
    statutTournee: row.statut_tournee,
    creeParAdminId: row.cree_par_admin_id ?? null,
    dateCreation: row.date_creation,
  };
}

/** Produit SQL brut + fiche Mongo optionnelle → objet API. */
export function mapProduit(row, fiche = null) {
  const prixUnitaire = toNumber(row.prix_unitaire);
  const tva = toNumber(row.tva);
  // Le prix catalogue est un prix de vente TTC ; la TVA est affichée à titre informatif.
  return {
    id: row.id,
    refThe: row.ref_the,
    libelle: row.libelle,
    famille: row.famille,
    origine: row.origine,
    conditionnement: row.conditionnement,
    poidsGrammes: row.poids_grammes ?? null,
    prixUnitaire: round2(prixUnitaire),
    prixTtc: round2(prixUnitaire),
    prixHt: round2(prixUnitaire / (1 + tva / 100)),
    tva: round2(tva),
    stockEntrepot: row.stock_entrepot,
    disponible: Boolean(row.actif) && row.stock_entrepot > 0,
    imageUrl: row.image_url ?? null,
    actif: Boolean(row.actif),
    dateCreation: row.date_creation,
    dateMaj: row.date_maj,
    fiche: fiche
      ? {
          accroche: fiche.accroche ?? '',
          histoire: fiche.histoire ?? '',
          terroir: fiche.terroir ?? '',
          notesDegustation: fiche.notesDegustation ?? [],
          intensite: fiche.intensite ?? null,
          temperatureInfusion: fiche.temperatureInfusion ?? null,
          tempsInfusion: fiche.tempsInfusion ?? '',
          bienfaits: fiche.bienfaits ?? [],
          conseils: fiche.conseils ?? [],
          conservation: fiche.conservation ?? '',
          tags: fiche.tags ?? [],
          avis: fiche.avis ?? [],
          noteMoyenne: calculerNoteMoyenne(fiche.avis ?? []),
          nombreAvis: (fiche.avis ?? []).length,
        }
      : null,
  };
}

export function calculerNoteMoyenne(avis) {
  if (!avis?.length) return null;
  const total = avis.reduce((sum, item) => sum + toNumber(item.note), 0);
  return round2(total / avis.length);
}

export function mapCommande(row) {
  return {
    id: row.cmd_id,
    numero: `CMD-${String(row.cmd_id).padStart(6, '0')}`,
    dateCommande: row.date_commande,
    clientId: row.client_id,
    vdrid: row.vdrid ?? null,
    montantTotal: toNumber(row.montant_total),
    statut: row.statut,
    modeSource: row.mode_source,
    adresseLivraison: row.adresse_livraison ?? null,
    note: row.note ?? null,
    dateLivraison: row.date_livraison ?? null,
    dateAnnulation: row.date_annulation ?? null,
  };
}

export function mapLigne(row) {
  const quantiteCommandee = row.quantite_commandee;
  const quantiteLivree = row.quantite_livree;
  const prix = toNumber(row.prix_unitaire_applique);
  return {
    ligneId: row.ligne_id,
    articleId: row.article_id,
    refArticle: row.ref_article,
    libelle: row.libelle_article,
    quantiteCommandee,
    quantiteLivree,
    quantiteRestante: Math.max(0, quantiteCommandee - quantiteLivree),
    prixUnitaire: round2(prix),
    tva: toNumber(row.tva_appliquee),
    totalCommande: round2(quantiteCommandee * prix),
    totalLivre: round2(quantiteLivree * prix),
  };
}

export function mapReglement(row) {
  return {
    id: row.id,
    cmdId: row.cmd_id,
    montantPaye: toNumber(row.montant_paye),
    resteAPayer: toNumber(row.reste_a_payer),
    modePaiement: row.mode_paiement,
    dateReglement: row.date_reglement,
  };
}
