import { getRequest, sql } from '../db/sql.js';
import { readLeaderboard } from './cache.service.js';
import { getDistributorCommissions } from './commission.service.js';
import { forbidden } from '../utils/errors.js';
import { monthRange, round2, toNumber } from '../utils/helpers.js';
import { mapClient, mapDistributeur, mapSecteur } from '../utils/mappers.js';
import { getOrderById, listOrders } from './order.service.js';

export async function getDistributeurByUserId(userId) {
  const result = await getRequest()
    .input('uid', sql.Int, userId)
    .query(
      `SELECT vdrid, user_id, nom, prenom, telephone, matricule_vehicule, objectif_mensuel,
              plafond_credit, statut_tournee, cree_par_admin_id, date_creation
       FROM dbo.distributeur WHERE user_id = @uid`,
    );
  const row = result.recordset[0];
  if (!row) throw forbidden('Profil distributeur introuvable.');
  return mapDistributeur(row);
}

export async function getSecteursForDistributeur(vdrid) {
  const result = await getRequest()
    .input('vdrid', sql.NVarChar(30), vdrid)
    .query(
      `SELECT s.sct_id, s.libelle, s.ville, s.zone_id, z.nom AS zone_nom, ds.ordre_passage,
              (SELECT COUNT(*) FROM dbo.client cl WHERE cl.secteur_id = s.sct_id) AS nb_clients
       FROM dbo.dist_sect ds
       JOIN dbo.secteur s ON s.sct_id = ds.sct_id
       JOIN dbo.zone z ON z.id = s.zone_id
       WHERE ds.vdrid = @vdrid
       ORDER BY ds.ordre_passage, s.libelle`,
    );
  return result.recordset.map((row) => ({
    ...mapSecteur(row),
    ordrePassage: row.ordre_passage,
    nombreClients: row.nb_clients,
  }));
}

export async function getDistributorClients(vdrid) {
  const result = await getRequest()
    .input('vdrid', sql.NVarChar(30), vdrid)
    .query(
      `SELECT cl.id, cl.user_id, cl.nom_commerce, cl.adresse, cl.secteur_id, cl.plafond_credit,
              s.libelle AS secteur_libelle, s.ville, z.nom AS zone_nom,
              u.nom_complet, u.email, u.telephone, ds.ordre_passage,
              (SELECT COUNT(*) FROM dbo.commande c WHERE c.client_id = cl.id) AS nb_commandes,
              ISNULL((
                SELECT SUM(lc.quantite_livree * lc.prix_unitaire_applique)
                FROM dbo.commande c JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
                WHERE c.client_id = cl.id AND c.statut = N'LIVREE'
              ), 0) AS chiffre_affaires
       FROM dbo.client cl
       JOIN dbo.utilisateur u ON u.id = cl.user_id
       JOIN dbo.secteur s ON s.sct_id = cl.secteur_id
       JOIN dbo.zone z ON z.id = s.zone_id
       JOIN dbo.dist_sect ds ON ds.sct_id = cl.secteur_id AND ds.vdrid = @vdrid
       ORDER BY ds.ordre_passage, cl.nom_commerce`,
    );
  return result.recordset.map((row) => ({
    ...mapClient(row),
    nomComplet: row.nom_complet,
    email: row.email,
    telephone: row.telephone,
    ordrePassage: row.ordre_passage,
    nombreCommandes: row.nb_commandes,
    chiffreAffaires: round2(toNumber(row.chiffre_affaires)),
  }));
}

export async function getDistributorStock(vdrid) {
  const result = await getRequest()
    .input('vdrid', sql.NVarChar(30), vdrid)
    .query(
      `SELECT a.id, a.ref_the, a.libelle, a.famille, a.conditionnement, a.prix_unitaire, a.tva, a.image_url,
              a.stock_entrepot, ISNULL(ds.quantite_embarquee, 0) AS stock_mobile, ds.date_maj
       FROM dbo.article_the a
       LEFT JOIN dbo.dist_stock ds ON ds.article_id = a.id AND ds.vdrid = @vdrid
       WHERE a.actif = 1
       ORDER BY a.famille, a.libelle`,
  );
  const produits = result.recordset.map((row) => ({
    articleId: row.id,
    refThe: row.ref_the,
    libelle: row.libelle,
    famille: row.famille,
    conditionnement: row.conditionnement,
    prixUnitaire: round2(toNumber(row.prix_unitaire)),
    tva: toNumber(row.tva),
    imageUrl: row.image_url,
    stockEntrepot: row.stock_entrepot,
    stockMobile: row.stock_mobile,
    valeurStock: round2(row.stock_mobile * toNumber(row.prix_unitaire)),
    dateMaj: row.date_maj ?? null,
  }));
  return {
    produits,
    totalUnites: produits.reduce((sum, item) => sum + item.stockMobile, 0),
    totalReferences: produits.filter((item) => item.stockMobile > 0).length,
    valeurTotale: round2(produits.reduce((sum, item) => sum + item.valeurStock, 0)),
  };
}

export async function getDistributorRoute(vdrid) {
  const [secteurs, clients, commandesActives, availableResult] = await Promise.all([
    getSecteursForDistributeur(vdrid),
    getDistributorClients(vdrid),
    listOrders({ role: 'DISTRIBUTEUR', vdrid, statut: 'EN_LIVRAISON', limit: 80 }),
    getRequest()
      .input('vdrid', sql.NVarChar(30), vdrid)
      .query(
        `SELECT c.cmd_id
         FROM dbo.commande c
         JOIN dbo.client cl ON cl.id = c.client_id
         JOIN dbo.dist_sect ds ON ds.sct_id = cl.secteur_id AND ds.vdrid = @vdrid
         WHERE c.statut = N'EN_ATTENTE' AND c.vdrid IS NULL
         ORDER BY c.date_commande DESC`,
      ),
  ]);
  const commandesDisponibles = await Promise.all(
    availableResult.recordset.map((row) => getOrderById(row.cmd_id)),
  );
  return { secteurs, clients, commandesActives, commandesDisponibles };
}

async function getMonthlyRank(vdrid, month, ca) {
  const { start, end } = monthRange(month);
  const result = await getRequest()
    .input('vdrid', sql.NVarChar(30), vdrid)
    .input('start', sql.DateTime2, start)
    .input('end', sql.DateTime2, end)
    .input('ca', sql.Decimal(12, 2), ca)
    .query(
      `WITH totaux AS (
         SELECT c.vdrid, SUM(lc.quantite_livree * lc.prix_unitaire_applique) AS ca
         FROM dbo.commande c JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
         WHERE c.statut = N'LIVREE' AND c.date_livraison >= @start AND c.date_livraison < @end
         GROUP BY c.vdrid
       )
       SELECT
         (SELECT COUNT(*) + 1 FROM totaux WHERE ca > @ca) AS rang,
         (SELECT COUNT(*) FROM dbo.distributeur d JOIN dbo.utilisateur u ON u.id = d.user_id WHERE u.actif = 1) AS total`,
    );
  const row = result.recordset[0];
  return { rang: row.rang, total: row.total };
}

export async function getDistributorOverview(vdrid, month) {
  const commissions = await getDistributorCommissions(vdrid, month);
  const { start, end } = monthRange(commissions.mois);

  const [stockResult, tachesResult, clientsResult, recentes] = await Promise.all([
    getDistributorStock(vdrid),
    getRequest()
      .input('vdrid', sql.NVarChar(30), vdrid)
      .query(
        `SELECT
           (SELECT COUNT(*) FROM dbo.commande WHERE vdrid = @vdrid AND statut = N'EN_LIVRAISON') AS a_livrer,
           (SELECT COUNT(*) FROM dbo.commande c
              JOIN dbo.client cl ON cl.id = c.client_id
              JOIN dbo.dist_sect ds ON ds.sct_id = cl.secteur_id AND ds.vdrid = @vdrid
            WHERE c.statut = N'EN_ATTENTE' AND c.vdrid IS NULL) AS disponibles`,
      ),
    getRequest()
      .input('vdrid', sql.NVarChar(30), vdrid)
      .query(
        `SELECT COUNT(DISTINCT cl.id) AS nb
         FROM dbo.client cl JOIN dbo.dist_sect ds ON ds.sct_id = cl.secteur_id AND ds.vdrid = @vdrid`,
      ),
    listOrders({ role: 'DISTRIBUTEUR', vdrid, statut: 'LIVREE', limit: 3 }),
  ]);

  const ranking = await getMonthlyRank(vdrid, commissions.mois, commissions.chiffreAffairesMois);
  // Le classement temps réel Redis est prioritaire s'il est disponible.
  let redisRank = null;
  const board = await readLeaderboard(commissions.mois, 100);
  if (board?.length) {
    const index = board.findIndex((entry) => entry.vdrid === vdrid);
    redisRank = index >= 0 ? index + 1 : null;
  }

  return {
    mois: commissions.mois,
    distributeur: commissions.distributeur,
    kpis: {
      chiffreAffairesMois: commissions.chiffreAffairesMois,
      objectifMensuel: commissions.objectifMensuel,
      progression: commissions.progression,
      resteAObjectif: commissions.resteAObjectif,
      commissionsMensuelles: commissions.commissionsMensuelles,
      commissionTotale: commissions.commissionTotale,
      nombreLivraisons: commissions.nombreLivraisons,
      commandesALivrer: tachesResult.recordset[0]?.a_livrer ?? 0,
      commandesDisponibles: tachesResult.recordset[0]?.disponibles ?? 0,
      stockUnites: stockResult.totalUnites,
      stockValeur: stockResult.valeurTotale,
      nombreClients: clientsResult.recordset[0]?.nb ?? 0,
      rang: redisRank ?? ranking.rang,
      nombreDistributeurs: ranking.total,
    },
    dernieresLivraisons: recentes,
  };
}

/** Liste des distributeurs (avec secteurs) pour l'administration. */
export async function listDistributeurs() {
  const distResult = await getRequest().query(
    `SELECT d.vdrid, d.user_id, d.nom, d.prenom, d.telephone, d.matricule_vehicule, d.objectif_mensuel,
            d.plafond_credit, d.statut_tournee, d.cree_par_admin_id, d.date_creation,
            u.email, u.actif, u.derniere_connexion
     FROM dbo.distributeur d JOIN dbo.utilisateur u ON u.id = d.user_id
     ORDER BY d.vdrid`,
  );
  const sectResult = await getRequest().query(
    `SELECT ds.vdrid, ds.sct_id, ds.ordre_passage, s.libelle, s.ville, s.zone_id, z.nom AS zone_nom
     FROM dbo.dist_sect ds
     JOIN dbo.secteur s ON s.sct_id = ds.sct_id
     JOIN dbo.zone z ON z.id = s.zone_id
     ORDER BY ds.ordre_passage, s.libelle`,
  );
  const byDist = new Map();
  for (const row of sectResult.recordset) {
    if (!byDist.has(row.vdrid)) byDist.set(row.vdrid, []);
    byDist.get(row.vdrid).push({ ...mapSecteur(row), ordrePassage: row.ordre_passage });
  }
  return distResult.recordset.map((row) => ({
    ...mapDistributeur(row),
    email: row.email,
    actif: Boolean(row.actif),
    derniereConnexion: row.derniere_connexion ?? null,
    secteurs: byDist.get(row.vdrid) ?? [],
  }));
}

