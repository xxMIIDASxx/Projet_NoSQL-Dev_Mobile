import bcrypt from 'bcryptjs';
import { getRequest, sql, withTransaction } from '../db/sql.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { currentMonthLabel, monthRange, round2, toNumber } from '../utils/helpers.js';
import { mapSecteur, mapUtilisateur, mapZone } from '../utils/mappers.js';
import { getUserProfile } from './auth.service.js';
import { listAuditLogs, writeAudit } from './audit.service.js';
import { invalidateCatalog, readLeaderboard, withStockLocks } from './cache.service.js';
import { getDistributorStock, listDistributeurs } from './distributor.service.js';
import { listOrders } from './order.service.js';
import { getAllCommissions } from './commission.service.js';

const BCRYPT_ROUNDS = 12;

/* ────────────────────────────── Tableau de bord ─────────────────────────── */

export async function getAdminDashboard() {
  const { start, end, label } = monthRange();
  const trendStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 5, 1));

  const [
    kpiResult,
    commissionResult,
    secteurResult,
    familleResult,
    tendanceResult,
    faibleResult,
    classementResult,
    recentes,
    audits,
  ] = await Promise.all([
    getRequest()
      .input('start', sql.DateTime2, start)
      .input('end', sql.DateTime2, end)
      .query(
        `SELECT
           (SELECT ISNULL(SUM(lc.quantite_livree * lc.prix_unitaire_applique), 0)
              FROM dbo.commande c JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
              WHERE c.statut = N'LIVREE') AS ca_total,
           (SELECT ISNULL(SUM(lc.quantite_livree * lc.prix_unitaire_applique), 0)
              FROM dbo.commande c JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
              WHERE c.statut = N'LIVREE' AND c.date_livraison >= @start AND c.date_livraison < @end) AS ca_mois,
           (SELECT COUNT(*) FROM dbo.commande) AS commandes_total,
           (SELECT COUNT(*) FROM dbo.commande WHERE statut = N'EN_ATTENTE') AS en_attente,
           (SELECT COUNT(*) FROM dbo.commande WHERE statut = N'EN_LIVRAISON') AS en_livraison,
           (SELECT COUNT(*) FROM dbo.commande WHERE statut = N'LIVREE') AS livrees,
           (SELECT COUNT(*) FROM dbo.commande WHERE statut = N'ANNULEE') AS annulees,
           (SELECT COUNT(*) FROM dbo.client) AS clients,
           (SELECT COUNT(*) FROM dbo.distributeur d JOIN dbo.utilisateur u ON u.id = d.user_id WHERE u.actif = 1) AS distributeurs,
           (SELECT COUNT(*) FROM dbo.article_the WHERE actif = 1) AS produits_actifs,
           (SELECT ISNULL(SUM(stock_entrepot * prix_unitaire), 0) FROM dbo.article_the WHERE actif = 1) AS valeur_stock,
           (SELECT ISNULL(SUM(montant_paye), 0) FROM dbo.reglement) AS encaisse_total,
           (SELECT ISNULL(SUM(d.objectif_mensuel), 0) FROM dbo.distributeur d JOIN dbo.utilisateur u ON u.id = d.user_id WHERE u.actif = 1) AS objectif_total`,
      ),
    getRequest()
      .input('start', sql.DateTime2, start)
      .input('end', sql.DateTime2, end)
      .query(
        `SELECT
           ISNULL(SUM(lc.quantite_livree * ISNULL(cm.montant, 0)), 0) AS commissions_total,
           ISNULL(SUM(CASE WHEN c.date_livraison >= @start AND c.date_livraison < @end
                           THEN lc.quantite_livree * ISNULL(cm.montant, 0) ELSE 0 END), 0) AS commissions_mois
         FROM dbo.commande c
         JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
         LEFT JOIN dbo.commission cm ON cm.vdrid = c.vdrid AND cm.article_id = lc.article_id
         WHERE c.statut = N'LIVREE'`,
      ),
    getRequest().query(
      `SELECT ISNULL(s.libelle, N'Non affecté') AS secteur, ISNULL(s.ville, N'') AS ville,
              SUM(lc.quantite_livree * lc.prix_unitaire_applique) AS chiffre_affaires,
              COUNT(DISTINCT c.cmd_id) AS commandes
       FROM dbo.commande c
       JOIN dbo.client cl ON cl.id = c.client_id
       LEFT JOIN dbo.secteur s ON s.sct_id = cl.secteur_id
       JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
       WHERE c.statut = N'LIVREE'
       GROUP BY s.libelle, s.ville
       ORDER BY chiffre_affaires DESC`,
    ),
    getRequest().query(
      `SELECT a.famille, SUM(lc.quantite_livree) AS quantite,
              SUM(lc.quantite_livree * lc.prix_unitaire_applique) AS chiffre_affaires
       FROM dbo.commande c
       JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
       JOIN dbo.article_the a ON a.id = lc.article_id
       WHERE c.statut = N'LIVREE'
       GROUP BY a.famille
       ORDER BY chiffre_affaires DESC`,
    ),
    getRequest()
      .input('trendStart', sql.DateTime2, trendStart)
      .query(
        `SELECT FORMAT(c.date_livraison, 'yyyy-MM') AS mois,
                SUM(lc.quantite_livree * lc.prix_unitaire_applique) AS chiffre_affaires,
                COUNT(DISTINCT c.cmd_id) AS commandes
         FROM dbo.commande c JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
         WHERE c.statut = N'LIVREE' AND c.date_livraison >= @trendStart
         GROUP BY FORMAT(c.date_livraison, 'yyyy-MM')
         ORDER BY mois`,
      ),
    getRequest().query(
      `SELECT TOP 6 id, ref_the, libelle, famille, stock_entrepot, prix_unitaire
       FROM dbo.article_the WHERE actif = 1 ORDER BY stock_entrepot ASC, libelle`,
    ),
    getRequest()
      .input('start', sql.DateTime2, start)
      .input('end', sql.DateTime2, end)
      .query(
        `SELECT TOP 5 c.vdrid, d.nom, d.prenom,
                SUM(lc.quantite_livree * lc.prix_unitaire_applique) AS chiffre_affaires,
                COUNT(DISTINCT c.cmd_id) AS livraisons
         FROM dbo.commande c
         JOIN dbo.distributeur d ON d.vdrid = c.vdrid
         JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
         WHERE c.statut = N'LIVREE' AND c.date_livraison >= @start AND c.date_livraison < @end
         GROUP BY c.vdrid, d.nom, d.prenom
         ORDER BY chiffre_affaires DESC`,
      ),
    listOrders({ role: 'ADMIN', limit: 5 }),
    listAuditLogs({ limit: 7 }),
  ]);

  const k = kpiResult.recordset[0];
  const c = commissionResult.recordset[0];
  const caTotal = round2(toNumber(k.ca_total));
  const encaisseTotal = round2(toNumber(k.encaisse_total));
  const caMois = round2(toNumber(k.ca_mois));

  // Complète les 6 derniers mois (même sans vente) pour un graphique lisible.
  const trendMap = new Map(
    tendanceResult.recordset.map((row) => [
      row.mois,
      { chiffreAffaires: round2(toNumber(row.chiffre_affaires)), commandes: row.commandes },
    ]),
  );
  const evolutionMensuelle = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const found = trendMap.get(key);
    evolutionMensuelle.push({
      mois: key,
      chiffreAffaires: found?.chiffreAffaires ?? 0,
      commandes: found?.commandes ?? 0,
    });
  }

  return {
    mois: label,
    kpis: {
      caTotal,
      caMois,
      commandesTotal: k.commandes_total,
      commandesEnAttente: k.en_attente,
      commandesEnLivraison: k.en_livraison,
      commandesLivrees: k.livrees,
      commandesAnnulees: k.annulees,
      clients: k.clients,
      distributeurs: k.distributeurs,
      produitsActifs: k.produits_actifs,
      valeurStockEntrepot: round2(toNumber(k.valeur_stock)),
      encaisseTotal,
      resteAEncaisser: round2(Math.max(0, caTotal - encaisseTotal)),
      commissionsTotal: round2(toNumber(c.commissions_total)),
      commissionsMois: round2(toNumber(c.commissions_mois)),
      objectifMensuelTotal: round2(toNumber(k.objectif_total)),
    },
    ventesParSecteur: secteurResult.recordset.map((row) => ({
      secteur: row.secteur,
      ville: row.ville,
      chiffreAffaires: round2(toNumber(row.chiffre_affaires)),
      commandes: row.commandes,
    })),
    ventesParFamille: familleResult.recordset.map((row) => ({
      famille: row.famille,
      quantite: row.quantite,
      chiffreAffaires: round2(toNumber(row.chiffre_affaires)),
    })),
    evolutionMensuelle,
    stockFaible: faibleResult.recordset.map((row) => ({
      id: row.id,
      refThe: row.ref_the,
      libelle: row.libelle,
      famille: row.famille,
      stockEntrepot: row.stock_entrepot,
      prixUnitaire: round2(toNumber(row.prix_unitaire)),
    })),
    classementMois: classementResult.recordset.map((row, index) => ({
      rang: index + 1,
      vdrid: row.vdrid,
      nom: row.nom,
      prenom: row.prenom,
      chiffreAffaires: round2(toNumber(row.chiffre_affaires)),
      livraisons: row.livraisons,
    })),
    recentes,
    auditsRecents: audits.map((item) => ({
      id: String(item._id),
      action: item.action,
      acteur: item.acteur,
      cible: item.cible,
      timestamp: item.timestamp,
    })),
  };
}

/* ─────────────────────────────── Utilisateurs ───────────────────────────── */

export async function listAllUsers({ role, search } = {}) {
  const like = search ? `%${search.trim()}%` : null;
  const results = [];

  if (!role || role === 'DISTRIBUTEUR') {
    const distributeurs = await listDistributeurs();
    for (const d of distributeurs) {
      const haystack = `${d.nom} ${d.prenom} ${d.email} ${d.vdrid}`.toLowerCase();
      if (!like || haystack.includes(search.trim().toLowerCase())) {
        results.push({
          id: d.vdrid,
          userId: d.userId,
          email: d.email,
          role: 'DISTRIBUTEUR',
          nomComplet: `${d.prenom} ${d.nom}`,
          telephone: d.telephone,
          actif: d.actif,
          dateCreation: d.dateCreation,
          details: d,
        });
      }
    }
  }

  if (!role || role === 'CLIENT') {
    const request = getRequest();
    if (search) request.input('search', sql.NVarChar(200), like);
    const clients = await request.query(
      `SELECT cl.id, cl.user_id, cl.nom_commerce, cl.adresse, cl.secteur_id, cl.plafond_credit,
              u.email, u.nom_complet, u.telephone, u.actif, u.date_creation,
              s.libelle AS secteur_libelle, s.ville
       FROM dbo.client cl
       JOIN dbo.utilisateur u ON u.id = cl.user_id
       LEFT JOIN dbo.secteur s ON s.sct_id = cl.secteur_id
       ${search ? 'WHERE u.nom_complet LIKE @search OR u.email LIKE @search OR cl.nom_commerce LIKE @search' : ''}
       ORDER BY u.date_creation DESC`,
    );
    for (const row of clients.recordset) {
      results.push({
        id: row.id,
        userId: row.user_id,
        email: row.email,
        role: 'CLIENT',
        nomComplet: row.nom_complet,
        telephone: row.telephone,
        actif: Boolean(row.actif),
        dateCreation: row.date_creation,
        details: {
          nomCommerce: row.nom_commerce,
          adresse: row.adresse,
          secteurId: row.secteur_id,
          secteurLibelle: row.secteur_libelle,
          ville: row.ville,
          plafondCredit: toNumber(row.plafond_credit),
        },
      });
    }
  }

  if (!role || role === 'ADMIN') {
    const request = getRequest();
    if (search) request.input('search', sql.NVarChar(200), like);
    const admins = await request.query(
      `SELECT u.id, u.email, u.nom_complet, u.telephone, u.actif, u.date_creation, u.zone_id, z.nom AS zone_nom
       FROM dbo.utilisateur u LEFT JOIN dbo.zone z ON z.id = u.zone_id
       WHERE u.role = N'ADMIN'
       ${search ? 'AND (u.nom_complet LIKE @search OR u.email LIKE @search)' : ''}
       ORDER BY u.date_creation`,
    );
    for (const row of admins.recordset) {
      results.push({
        id: row.id,
        userId: row.id,
        email: row.email,
        role: 'ADMIN',
        nomComplet: row.nom_complet,
        telephone: row.telephone,
        actif: Boolean(row.actif),
        dateCreation: row.date_creation,
        details: { zoneId: row.zone_id, zoneNom: row.zone_nom },
      });
    }
  }

  return results;
}

async function resolveSecteurs(secteurIds) {
  const ids = [...new Set((secteurIds || []).map(Number).filter(Number.isFinite))];
  if (!ids.length) throw badRequest('Sélectionnez au moins un secteur pour le distributeur.');
  const request = getRequest();
  ids.forEach((id, index) => request.input(`s${index}`, sql.Int, id));
  const result = await request.query(
    `SELECT sct_id, zone_id FROM dbo.secteur WHERE sct_id IN (${ids.map((_, index) => `@s${index}`).join(',')})`,
  );
  if (result.recordset.length !== ids.length) throw badRequest('Un ou plusieurs secteurs sont inconnus.');
  return ids.map((id, index) => ({
    sctId: id,
    ordrePassage: index + 1,
    zoneId: result.recordset.find((row) => row.sct_id === id)?.zone_id ?? null,
  }));
}

export async function createDistributeur(body, req) {
  const email = body.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(body.password, BCRYPT_ROUNDS);
  const secteurs = await resolveSecteurs(body.secteurIds);

  let result;
  try {
    result = await withTransaction(async (transaction) => {
      const userResult = await new sql.Request(transaction)
        .input('email', sql.NVarChar(190), email)
        .input('hash', sql.NVarChar(255), passwordHash)
        .input('nomComplet', sql.NVarChar(160), `${body.prenom} ${body.nom}`.trim())
        .input('telephone', sql.NVarChar(30), body.telephone?.trim() || null)
        .input('zoneId', sql.Int, secteurs[0].zoneId)
        .query(
          `INSERT INTO dbo.utilisateur (email, mot_de_passe_hash, nom_complet, telephone, role, zone_id)
           OUTPUT INSERTED.id
           VALUES (@email, @hash, @nomComplet, @telephone, N'DISTRIBUTEUR', @zoneId)`,
        );
      const userId = userResult.recordset[0].id;
      const vdrid = `DIST-${String(userId).padStart(4, '0')}`;
      await new sql.Request(transaction)
        .input('vdrid', sql.NVarChar(30), vdrid)
        .input('userId', sql.Int, userId)
        .input('nom', sql.NVarChar(100), body.nom.trim())
        .input('prenom', sql.NVarChar(100), body.prenom.trim())
        .input('telephone', sql.NVarChar(30), body.telephone?.trim() || null)
        .input('vehicule', sql.NVarChar(60), body.matriculeVehicule?.trim() || null)
        .input('objectif', sql.Decimal(12, 2), round2(toNumber(body.objectifMensuel)))
        .input('plafond', sql.Decimal(12, 2), round2(toNumber(body.plafondCredit)))
        .input('adminId', sql.Int, req.user.id)
        .query(
          `INSERT INTO dbo.distributeur
             (vdrid, user_id, nom, prenom, telephone, matricule_vehicule, objectif_mensuel, plafond_credit, cree_par_admin_id)
           VALUES (@vdrid, @userId, @nom, @prenom, @telephone, @vehicule, @objectif, @plafond, @adminId)`,
        );
      for (const secteur of secteurs) {
        await new sql.Request(transaction)
          .input('vdrid', sql.NVarChar(30), vdrid)
          .input('sctId', sql.Int, secteur.sctId)
          .input('ordre', sql.Int, secteur.ordrePassage)
          .query('INSERT INTO dbo.dist_sect (vdrid, sct_id, ordre_passage) VALUES (@vdrid, @sctId, @ordre)');
      }
      return { userId, vdrid };
    });
  } catch (error) {
    if (error?.number === 2627 || error?.number === 2601) {
      throw conflict('EMAIL_EXISTANT', 'Un compte existe déjà avec cette adresse email.');
    }
    throw error;
  }

  await writeAudit({
    req,
    action: 'DISTRIBUTEUR_CREE',
    cible: { type: 'distributeur', id: result.vdrid },
    details: { email, nom: body.nom, prenom: body.prenom, secteurs: secteurs.map((s) => s.sctId) },
  });
  return getUserProfile(result.userId);
}

export async function updateDistributeur(vdrid, body, req) {
  const existing = await getRequest()
    .input('vdrid', sql.NVarChar(30), vdrid)
    .query(
      `SELECT d.vdrid, d.user_id, d.nom, d.prenom, d.telephone, d.matricule_vehicule, d.objectif_mensuel,
              d.plafond_credit, d.statut_tournee
       FROM dbo.distributeur d WHERE d.vdrid = @vdrid`,
    );
  const current = existing.recordset[0];
  if (!current) throw notFound('Distributeur introuvable');

  const nom = body.nom?.trim() ?? current.nom;
  const prenom = body.prenom?.trim() ?? current.prenom;
  const telephone = body.telephone !== undefined ? body.telephone.trim() || null : current.telephone;
  const matricule = body.matriculeVehicule !== undefined ? body.matriculeVehicule.trim() || null : current.matricule_vehicule;
  const objectif = body.objectifMensuel !== undefined ? round2(toNumber(body.objectifMensuel)) : toNumber(current.objectif_mensuel);
  const plafond = body.plafondCredit !== undefined ? round2(toNumber(body.plafondCredit)) : toNumber(current.plafond_credit);
  const statut = body.statutTournee ?? current.statut_tournee;
  const secteurs = body.secteurIds !== undefined ? await resolveSecteurs(body.secteurIds) : null;

  await withTransaction(async (transaction) => {
    await new sql.Request(transaction)
      .input('userId', sql.Int, current.user_id)
      .input('nomComplet', sql.NVarChar(160), `${prenom} ${nom}`.trim())
      .input('telephone', sql.NVarChar(30), telephone)
      .query('UPDATE dbo.utilisateur SET nom_complet = @nomComplet, telephone = @telephone WHERE id = @userId');

    await new sql.Request(transaction)
      .input('vdrid', sql.NVarChar(30), vdrid)
      .input('nom', sql.NVarChar(100), nom)
      .input('prenom', sql.NVarChar(100), prenom)
      .input('telephone', sql.NVarChar(30), telephone)
      .input('vehicule', sql.NVarChar(60), matricule)
      .input('objectif', sql.Decimal(12, 2), objectif)
      .input('plafond', sql.Decimal(12, 2), plafond)
      .input('statut', sql.NVarChar(20), statut)
      .query(
        `UPDATE dbo.distributeur
         SET nom = @nom, prenom = @prenom, telephone = @telephone, matricule_vehicule = @vehicule,
             objectif_mensuel = @objectif, plafond_credit = @plafond, statut_tournee = @statut
         WHERE vdrid = @vdrid`,
      );

    if (secteurs) {
      await new sql.Request(transaction)
        .input('vdrid', sql.NVarChar(30), vdrid)
        .query('DELETE FROM dbo.dist_sect WHERE vdrid = @vdrid');
      for (const secteur of secteurs) {
        await new sql.Request(transaction)
          .input('vdrid', sql.NVarChar(30), vdrid)
          .input('sctId', sql.Int, secteur.sctId)
          .input('ordre', sql.Int, secteur.ordrePassage)
          .query('INSERT INTO dbo.dist_sect (vdrid, sct_id, ordre_passage) VALUES (@vdrid, @sctId, @ordre)');
      }
    }
  });

  await writeAudit({
    req,
    action: 'DISTRIBUTEUR_MODIFIE',
    cible: { type: 'distributeur', id: vdrid },
    details: { champs: Object.keys(body) },
  });
  return getUserProfile(current.user_id);
}

export async function createAdmin(body, req) {
  const email = body.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(body.password, BCRYPT_ROUNDS);
  let userId;
  try {
    const result = await getRequest()
      .input('email', sql.NVarChar(190), email)
      .input('hash', sql.NVarChar(255), passwordHash)
      .input('nomComplet', sql.NVarChar(160), body.nomComplet.trim())
      .input('telephone', sql.NVarChar(30), body.telephone?.trim() || null)
      .input('zoneId', sql.Int, body.zoneId ? Number(body.zoneId) : null)
      .query(
        `INSERT INTO dbo.utilisateur (email, mot_de_passe_hash, nom_complet, telephone, role, zone_id)
         OUTPUT INSERTED.id
         VALUES (@email, @hash, @nomComplet, @telephone, N'ADMIN', @zoneId)`,
      );
    userId = result.recordset[0].id;
  } catch (error) {
    if (error?.number === 2627 || error?.number === 2601) {
      throw conflict('EMAIL_EXISTANT', 'Un compte existe déjà avec cette adresse email.');
    }
    throw error;
  }
  await writeAudit({
    req,
    action: 'ADMIN_CREE',
    cible: { type: 'utilisateur', id: userId },
    details: { email, nomComplet: body.nomComplet },
  });
  return getUserProfile(userId);
}

export async function setUserActive(userId, actif, req) {
  const id = Number(userId);
  if (id === req.user.id) throw forbidden('Vous ne pouvez pas suspendre votre propre compte.');
  const existing = await getRequest().input('id', sql.Int, id).query(
    'SELECT id, email, role, nom_complet, telephone, actif, zone_id, date_creation, derniere_connexion FROM dbo.utilisateur WHERE id = @id',
  );
  const row = existing.recordset[0];
  if (!row) throw notFound('Utilisateur introuvable');

  // Un autre administrateur actif doit toujours pouvoir reprendre la main.
  if (row.role === 'ADMIN' && !actif) {
    const admins = await getRequest()
      .input('id', sql.Int, id)
      .query(`SELECT COUNT(*) AS nb FROM dbo.utilisateur WHERE role = N'ADMIN' AND actif = 1 AND id <> @id`);
    if ((admins.recordset[0]?.nb ?? 0) === 0) {
      throw conflict('DERNIER_ADMIN', 'Impossible de suspendre le dernier administrateur actif.');
    }
  }

  await getRequest()
    .input('id', sql.Int, id)
    .input('actif', sql.Bit, Boolean(actif))
    .query('UPDATE dbo.utilisateur SET actif = @actif WHERE id = @id');

  await writeAudit({
    req,
    action: actif ? 'COMPTE_REACTIVE' : 'COMPTE_SUSPENDU',
    cible: { type: 'utilisateur', id },
    details: { email: row.email, role: row.role },
  });
  return { ...mapUtilisateur({ ...row, actif: Boolean(actif) }) };
}

/* ────────────────────────────── Zones & secteurs ────────────────────────── */

export async function getZonesWithSecteurs() {
  const [zonesResult, secteursResult] = await Promise.all([
    getRequest().query('SELECT id, nom, date_creation FROM dbo.zone ORDER BY nom'),
    getRequest().query(
      `SELECT s.sct_id, s.libelle, s.ville, s.zone_id, z.nom AS zone_nom,
              (SELECT COUNT(*) FROM dbo.client cl WHERE cl.secteur_id = s.sct_id) AS nb_clients,
              (SELECT COUNT(*) FROM dbo.client cl WHERE cl.secteur_id = s.sct_id AND cl.secteur_id IS NOT NULL) AS nb_clients_affectes,
              (SELECT COUNT(*) FROM dbo.dist_sect ds WHERE ds.sct_id = s.sct_id) AS nb_distributeurs
       FROM dbo.secteur s JOIN dbo.zone z ON z.id = s.zone_id
       ORDER BY z.nom, s.libelle`,
    ),
  ]);
  const secteurs = secteursResult.recordset.map((row) => ({
    ...mapSecteur(row),
    nombreClients: row.nb_clients,
    nombreDistributeurs: row.nb_distributeurs,
  }));
  return zonesResult.recordset.map((zone) => ({
    ...mapZone(zone),
    secteurs: secteurs.filter((s) => s.zoneId === zone.id),
  }));
}

export async function createZone(body, req) {
  try {
    const result = await getRequest()
      .input('nom', sql.NVarChar(100), body.nom.trim())
      .query('INSERT INTO dbo.zone (nom) OUTPUT INSERTED.id, INSERTED.nom, INSERTED.date_creation VALUES (@nom)');
    await writeAudit({ req, action: 'ZONE_CREEE', cible: { type: 'zone', id: result.recordset[0].id }, details: { nom: body.nom } });
    return mapZone(result.recordset[0]);
  } catch (error) {
    if (error?.number === 2627 || error?.number === 2601) throw conflict('ZONE_EXISTANTE', 'Cette zone existe déjà.');
    throw error;
  }
}

export async function updateZone(zoneId, body, req) {
  try {
    const result = await getRequest()
      .input('id', sql.Int, Number(zoneId))
      .input('nom', sql.NVarChar(100), body.nom.trim())
      .query('UPDATE dbo.zone SET nom = @nom OUTPUT INSERTED.id, INSERTED.nom, INSERTED.date_creation WHERE id = @id');
    if (!result.recordset[0]) throw notFound('Zone introuvable');
    await writeAudit({ req, action: 'ZONE_MODIFIEE', cible: { type: 'zone', id: Number(zoneId) }, details: { nom: body.nom } });
    return mapZone(result.recordset[0]);
  } catch (error) {
    if (error?.number === 2627 || error?.number === 2601) throw conflict('ZONE_EXISTANTE', 'Cette zone existe déjà.');
    throw error;
  }
}

export async function createSecteur(body, req) {
  const zone = await getRequest().input('id', sql.Int, body.zoneId).query('SELECT id FROM dbo.zone WHERE id = @id');
  if (!zone.recordset[0]) throw badRequest('Zone inconnue.');
  try {
    const result = await getRequest()
      .input('libelle', sql.NVarChar(120), body.libelle.trim())
      .input('ville', sql.NVarChar(100), body.ville.trim())
      .input('zoneId', sql.Int, body.zoneId)
      .query(
        `INSERT INTO dbo.secteur (libelle, ville, zone_id) OUTPUT INSERTED.sct_id, INSERTED.libelle, INSERTED.ville, INSERTED.zone_id
         VALUES (@libelle, @ville, @zoneId)`,
      );
    await writeAudit({
      req,
      action: 'SECTEUR_CREE',
      cible: { type: 'secteur', id: result.recordset[0].sct_id },
      details: { libelle: body.libelle, ville: body.ville, zoneId: body.zoneId },
    });
    return mapSecteur(result.recordset[0]);
  } catch (error) {
    if (error?.number === 2627 || error?.number === 2601) {
      throw conflict('SECTEUR_EXISTANT', 'Ce secteur existe déjà dans cette zone.');
    }
    throw error;
  }
}

export async function updateSecteur(sctId, body, req) {
  const existing = await getRequest()
    .input('id', sql.Int, Number(sctId))
    .query('SELECT sct_id, libelle, ville, zone_id FROM dbo.secteur WHERE sct_id = @id');
  const current = existing.recordset[0];
  if (!current) throw notFound('Secteur introuvable');
  const libelle = body.libelle?.trim() ?? current.libelle;
  const ville = body.ville?.trim() ?? current.ville;
  const zoneId = body.zoneId ?? current.zone_id;
  try {
    const result = await getRequest()
      .input('id', sql.Int, Number(sctId))
      .input('libelle', sql.NVarChar(120), libelle)
      .input('ville', sql.NVarChar(100), ville)
      .input('zoneId', sql.Int, zoneId)
      .query(
        `UPDATE dbo.secteur SET libelle = @libelle, ville = @ville, zone_id = @zoneId
         OUTPUT INSERTED.sct_id, INSERTED.libelle, INSERTED.ville, INSERTED.zone_id WHERE sct_id = @id`,
      );
    await writeAudit({ req, action: 'SECTEUR_MODIFIE', cible: { type: 'secteur', id: Number(sctId) }, details: { libelle, ville, zoneId } });
    return mapSecteur(result.recordset[0]);
  } catch (error) {
    if (error?.number === 2627 || error?.number === 2601) {
      throw conflict('SECTEUR_EXISTANT', 'Ce secteur existe déjà dans cette zone.');
    }
    throw error;
  }
}

/* ──────────────────────────────── Stock ─────────────────────────────────── */

export async function getAdminStock() {
  const [productsResult, distStockResult] = await Promise.all([
    getRequest().query(
      `SELECT a.id, a.ref_the, a.libelle, a.famille, a.conditionnement, a.prix_unitaire, a.actif,
              a.stock_entrepot,
              ISNULL((SELECT SUM(ds.quantite_embarquee) FROM dbo.dist_stock ds WHERE ds.article_id = a.id), 0) AS stock_distribue
       FROM dbo.article_the a ORDER BY a.actif DESC, a.famille, a.libelle`,
    ),
    getRequest().query(
      `SELECT ds.vdrid, d.nom, d.prenom, ds.article_id, a.ref_the, a.libelle, a.famille,
              ds.quantite_embarquee, a.prix_unitaire, ds.date_maj
       FROM dbo.dist_stock ds
       JOIN dbo.distributeur d ON d.vdrid = ds.vdrid
       JOIN dbo.article_the a ON a.id = ds.article_id
       WHERE ds.quantite_embarquee > 0
       ORDER BY d.nom, a.libelle`,
    ),
  ]);
  const produits = productsResult.recordset.map((row) => ({
    id: row.id,
    refThe: row.ref_the,
    libelle: row.libelle,
    famille: row.famille,
    conditionnement: row.conditionnement,
    prixUnitaire: round2(toNumber(row.prix_unitaire)),
    actif: Boolean(row.actif),
    stockEntrepot: row.stock_entrepot,
    stockDistribue: row.stock_distribue,
    stockTotal: row.stock_entrepot + row.stock_distribue,
    valeurEntrepot: round2(row.stock_entrepot * toNumber(row.prix_unitaire)),
  }));
  const stockDistributeurs = distStockResult.recordset.map((row) => ({
    vdrid: row.vdrid,
    distributeur: `${row.prenom} ${row.nom}`,
    articleId: row.article_id,
    refThe: row.ref_the,
    libelle: row.libelle,
    famille: row.famille,
    quantite: row.quantite_embarquee,
    valeur: round2(row.quantite_embarquee * toNumber(row.prix_unitaire)),
    dateMaj: row.date_maj,
  }));
  return {
    produits,
    stockDistributeurs,
    totaux: {
      unitesEntrepot: produits.reduce((sum, item) => sum + item.stockEntrepot, 0),
      unitesDistribuees: produits.reduce((sum, item) => sum + item.stockDistribue, 0),
      valeurEntrepot: round2(produits.reduce((sum, item) => sum + item.valeurEntrepot, 0)),
      valeurDistribuee: round2(stockDistributeurs.reduce((sum, item) => sum + item.valeur, 0)),
    },
  };
}

/** Transfert transactionnel entrepôt → véhicule distributeur. */
export async function transferStock(body, req) {
  const distResult = await getRequest()
    .input('vdrid', sql.NVarChar(30), body.distributeurId)
    .query(
      `SELECT d.vdrid, d.nom, d.prenom, u.actif FROM dbo.distributeur d
       JOIN dbo.utilisateur u ON u.id = d.user_id WHERE d.vdrid = @vdrid`,
    );
  const dist = distResult.recordset[0];
  if (!dist) throw notFound('Distributeur introuvable');
  if (!dist.actif) throw conflict('COMPTE_INACTIF', 'Ce distributeur est suspendu.');

  const aggregated = new Map();
  for (const item of body.items) {
    aggregated.set(Number(item.articleId), (aggregated.get(Number(item.articleId)) || 0) + Number(item.quantite));
  }
  const items = [...aggregated.entries()]
    .map(([articleId, quantite]) => ({ articleId, quantite }))
    .sort((a, b) => a.articleId - b.articleId);

  const summary = await withStockLocks(
    items.map((item) => item.articleId),
    () =>
      withTransaction(async (transaction) => {
        let totalUnites = 0;
        for (const item of items) {
          const productResult = await new sql.Request(transaction)
            .input('id', sql.Int, item.articleId)
            .query('SELECT id, libelle, stock_entrepot, actif FROM dbo.article_the WITH (UPDLOCK, HOLDLOCK) WHERE id = @id');
          const product = productResult.recordset[0];
          if (!product || !product.actif) {
            throw conflict('PRODUIT_INDISPONIBLE', `Produit #${item.articleId} introuvable ou désactivé.`);
          }
          if (product.stock_entrepot < item.quantite) {
            throw conflict(
              'STOCK_ENTREPOT_INSUFFISANT',
              `Stock entrepôt insuffisant pour « ${product.libelle} » : ${product.stock_entrepot} disponible(s).`,
              { articleId: item.articleId, disponible: product.stock_entrepot, demande: item.quantite },
            );
          }
          await new sql.Request(transaction)
            .input('id', sql.Int, item.articleId)
            .input('qty', sql.Int, item.quantite)
            .query(
              `UPDATE dbo.article_the SET stock_entrepot = stock_entrepot - @qty, date_maj = SYSUTCDATETIME() WHERE id = @id`,
            );
          await new sql.Request(transaction)
            .input('vdrid', sql.NVarChar(30), body.distributeurId)
            .input('articleId', sql.Int, item.articleId)
            .input('qty', sql.Int, item.quantite)
            .query(
              `UPDATE dbo.dist_stock
               SET quantite_embarquee = quantite_embarquee + @qty, date_maj = SYSUTCDATETIME()
               WHERE vdrid = @vdrid AND article_id = @articleId;
               IF @@ROWCOUNT = 0
                 INSERT INTO dbo.dist_stock (vdrid, article_id, quantite_embarquee) VALUES (@vdrid, @articleId, @qty);`,
            );
          totalUnites += item.quantite;
        }
        return { totalUnites, references: items.length };
      }, 'SERIALIZABLE'),
  );

  await invalidateCatalog();
  await writeAudit({
    req,
    action: 'TRANSFERT_STOCK',
    cible: { type: 'distributeur', id: body.distributeurId },
    details: { items, ...summary, distributeur: `${dist.prenom} ${dist.nom}` },
  });
  const stockDistributeur = await getDistributorStock(body.distributeurId);
  return { ...summary, stockDistributeur };
}

/* ─────────────────────── Classement & règlements ────────────────────────── */

export async function getLeaderboardAdmin(period = 'all') {
  const cleanPeriod = /^\d{4}-\d{2}$/.test(period) ? period : 'all';
  const namesResult = await getRequest().query('SELECT vdrid, nom, prenom, matricule_vehicule FROM dbo.distributeur');
  const names = new Map(namesResult.recordset.map((row) => [row.vdrid, row]));

  const cached = await readLeaderboard(cleanPeriod, 10);
  if (cached?.length) {
    return {
      source: 'redis',
      periode: cleanPeriod,
      classement: cached.map((entry, index) => ({
        rang: index + 1,
        vdrid: entry.vdrid,
        nom: names.get(entry.vdrid)?.nom ?? '',
        prenom: names.get(entry.vdrid)?.prenom ?? '',
        matriculeVehicule: names.get(entry.vdrid)?.matricule_vehicule ?? null,
        chiffreAffaires: round2(entry.score),
      })),
    };
  }

  const request = getRequest();
  let dateFilter = '';
  if (cleanPeriod !== 'all') {
    const { start, end } = monthRange(cleanPeriod);
    request.input('start', sql.DateTime2, start).input('end', sql.DateTime2, end);
    dateFilter = 'AND c.date_livraison >= @start AND c.date_livraison < @end';
  }
  const result = await request.query(
    `SELECT TOP 10 c.vdrid, d.nom, d.prenom, d.matricule_vehicule,
            SUM(lc.quantite_livree * lc.prix_unitaire_applique) AS chiffre_affaires
     FROM dbo.commande c
     JOIN dbo.distributeur d ON d.vdrid = c.vdrid
     JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
     WHERE c.statut = N'LIVREE' ${dateFilter}
     GROUP BY c.vdrid, d.nom, d.prenom, d.matricule_vehicule
     ORDER BY chiffre_affaires DESC`,
  );
  return {
    source: 'sql',
    periode: cleanPeriod,
    classement: result.recordset.map((row, index) => ({
      rang: index + 1,
      vdrid: row.vdrid,
      nom: row.nom,
      prenom: row.prenom,
      matriculeVehicule: row.matricule_vehicule,
      chiffreAffaires: round2(toNumber(row.chiffre_affaires)),
    })),
  };
}

export async function listReglementsAdmin(limit = 80) {
  const result = await getRequest()
    .input('limit', sql.Int, Math.min(Math.max(Number(limit) || 80, 1), 200))
    .query(
      `SELECT TOP (@limit) r.id, r.cmd_id, r.montant_paye, r.reste_a_payer, r.mode_paiement, r.date_reglement,
              cl.nom_commerce, d.nom AS dist_nom, d.prenom AS dist_prenom
       FROM dbo.reglement r
       JOIN dbo.commande c ON c.cmd_id = r.cmd_id
       JOIN dbo.client cl ON cl.id = c.client_id
       LEFT JOIN dbo.distributeur d ON d.vdrid = c.vdrid
       ORDER BY r.date_reglement DESC, r.id DESC`,
    );
  return result.recordset.map((row) => ({
    id: row.id,
    cmdId: row.cmd_id,
    numeroCommande: `CMD-${String(row.cmd_id).padStart(6, '0')}`,
    montantPaye: round2(toNumber(row.montant_paye)),
    resteAPayer: round2(toNumber(row.reste_a_payer)),
    modePaiement: row.mode_paiement,
    dateReglement: row.date_reglement,
    client: row.nom_commerce,
    distributeur: row.dist_nom ? `${row.dist_prenom} ${row.dist_nom}` : null,
  }));
}

export { currentMonthLabel, getAllCommissions };
