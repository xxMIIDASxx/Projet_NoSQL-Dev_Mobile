import { getRequest, sql, withTransaction } from '../db/sql.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { round2, toNumber } from '../utils/helpers.js';
import { mapLigne, mapReglement } from '../utils/mappers.js';
import { writeAudit } from './audit.service.js';
import { incrementLeaderboard, invalidateCatalog, withStockLocks } from './cache.service.js';

const TOLERANCE = 0.005;
// Seul l'encaissement en espèces est activé. La carte bancaire est affichée « Bientôt »
// dans l'application mobile ; elle sera acceptée ici dès son activation.
const MODES_PAIEMENT = ['ESPECES'];
const MODE_PAIEMENT_ERREUR =
  'Mode de paiement indisponible : seul le paiement en espèces est accepté pour le moment (carte bancaire : bientôt).';

const ORDER_HEADER_QUERY = `
  SELECT c.cmd_id, c.date_commande, c.client_id, c.vdrid, c.montant_total, c.statut, c.mode_source,
         c.adresse_livraison, c.note, c.date_livraison, c.date_annulation,
         cl.user_id AS client_user_id, cl.nom_commerce, cl.adresse AS client_adresse,
         cl.secteur_id, cl.plafond_credit, s.libelle AS secteur_libelle, s.ville AS secteur_ville,
         u.nom_complet AS client_nom, u.email AS client_email, u.telephone AS client_telephone,
         d.nom AS dist_nom, d.prenom AS dist_prenom, d.telephone AS dist_telephone,
         d.matricule_vehicule AS dist_vehicule
  FROM dbo.commande c
  JOIN dbo.client cl ON cl.id = c.client_id
  JOIN dbo.utilisateur u ON u.id = cl.user_id
  LEFT JOIN dbo.secteur s ON s.sct_id = cl.secteur_id
  LEFT JOIN dbo.distributeur d ON d.vdrid = c.vdrid`;

/* ───────────────────────────── Lecture commandes ───────────────────────── */

export async function getOrderById(orderId) {
  const id = Number(orderId);
  const headerResult = await getRequest()
    .input('id', sql.Int, id)
    .query(`${ORDER_HEADER_QUERY} WHERE c.cmd_id = @id`);
  const row = headerResult.recordset[0];
  if (!row) throw notFound('Commande introuvable');

  const [linesResult, paymentsResult] = await Promise.all([
    getRequest()
      .input('id', sql.Int, id)
      .query('SELECT * FROM dbo.ligne_commande WHERE cmd_id = @id ORDER BY ligne_id'),
    getRequest()
      .input('id', sql.Int, id)
      .query('SELECT * FROM dbo.reglement WHERE cmd_id = @id ORDER BY date_reglement, id'),
  ]);

  const lignes = linesResult.recordset.map(mapLigne);
  const reglements = paymentsResult.recordset.map(mapReglement);
  const montantLivre = round2(lignes.reduce((sum, line) => sum + line.totalLivre, 0));
  const totalPaye = round2(reglements.reduce((sum, payment) => sum + payment.montantPaye, 0));
  const resteAPayer = montantLivre > 0 ? round2(Math.max(0, montantLivre - totalPaye)) : 0;
  const statutPaiement =
    montantLivre <= 0
      ? 'NON_APPLICABLE'
      : totalPaye <= TOLERANCE
        ? 'IMPAYE'
        : resteAPayer <= TOLERANCE
          ? 'PAYE'
          : 'PARTIEL';

  return {
    id: row.cmd_id,
    numero: `CMD-${String(row.cmd_id).padStart(6, '0')}`,
    dateCommande: row.date_commande,
    clientId: row.client_id,
    client: {
      id: row.client_id,
      userId: row.client_user_id,
      nomCommerce: row.nom_commerce,
      nomComplet: row.client_nom,
      email: row.client_email,
      telephone: row.client_telephone,
      adresse: row.client_adresse,
      secteurId: row.secteur_id ?? null,
      secteurLibelle: row.secteur_libelle ?? null,
      ville: row.secteur_ville ?? null,
      plafondCredit: toNumber(row.plafond_credit),
    },
    distributeurId: row.vdrid ?? null,
    distributeur: row.vdrid
      ? {
          vdrid: row.vdrid,
          nom: row.dist_nom,
          prenom: row.dist_prenom,
          telephone: row.dist_telephone,
          matriculeVehicule: row.dist_vehicule,
        }
      : null,
    montantTotal: toNumber(row.montant_total),
    statut: row.statut,
    modeSource: row.mode_source,
    adresseLivraison: row.adresse_livraison ?? row.client_adresse ?? null,
    note: row.note ?? null,
    dateLivraison: row.date_livraison ?? null,
    dateAnnulation: row.date_annulation ?? null,
    lignes,
    reglements,
    montantLivre,
    totalPaye,
    resteAPayer,
    statutPaiement,
    estPayee: statutPaiement === 'PAYE',
  };
}

async function hydrateOrderIds(ids) {
  return Promise.all(ids.map((id) => getOrderById(id)));
}

/**
 * Liste paginée selon le rôle.
 * @param {{role: string, userId?: number, clientId?: number, vdrid?: string, statut?: string, search?: string, limit?: number}} options
 */
export async function listOrders(options = {}) {
  const { role, userId, clientId, vdrid, statut, search, limit = 60 } = options;
  const conditions = ['1 = 1'];
  const inputs = [];

  if (role === 'CLIENT') {
    conditions.push('cl.user_id = @uid');
    inputs.push(['uid', sql.Int, userId]);
  } else if (role === 'DISTRIBUTEUR') {
    conditions.push('c.vdrid = @vdrid');
    inputs.push(['vdrid', sql.NVarChar(30), vdrid]);
  } else if (clientId) {
    conditions.push('c.client_id = @clientId');
    inputs.push(['clientId', sql.Int, clientId]);
  }

  if (statut) {
    conditions.push('c.statut = @statut');
    inputs.push(['statut', sql.NVarChar(20), statut]);
  }
  if (search) {
    conditions.push(
      `(u.nom_complet LIKE @search OR u.email LIKE @search OR cl.nom_commerce LIKE @search OR CAST(c.cmd_id AS NVARCHAR(20)) LIKE @search)`,
    );
    inputs.push(['search', sql.NVarChar(200), `%${search.trim()}%`]);
  }

  const request = getRequest();
  inputs.forEach(([name, type, value]) => request.input(name, type, value));
  request.input('limit', sql.Int, Math.min(Math.max(Number(limit) || 60, 1), 200));
  const result = await request.query(
    `SELECT c.cmd_id
     FROM dbo.commande c
     JOIN dbo.client cl ON cl.id = c.client_id
     JOIN dbo.utilisateur u ON u.id = cl.user_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY c.date_commande DESC, c.cmd_id DESC
     OFFSET 0 ROWS FETCH NEXT @limit ROWS ONLY`,
  );
  return hydrateOrderIds(result.recordset.map((row) => row.cmd_id));
}

/* ─────────────────────────── Création commande client ───────────────────── */

export async function placeClientOrder(userId, body, req) {
  const clientResult = await getRequest()
    .input('uid', sql.Int, userId)
    .query(
      `SELECT cl.id, cl.nom_commerce, cl.adresse, cl.secteur_id
       FROM dbo.client cl WHERE cl.user_id = @uid`,
    );
  const client = clientResult.recordset[0];
  if (!client) throw forbidden('Profil client introuvable.');

  const adresseLivraison = (body.adresseLivraison || client.adresse || '').trim();
  if (!adresseLivraison) {
    throw badRequest('Renseignez une adresse de livraison (ou complétez votre adresse dans le profil).');
  }

  // Fusion des doublons + ordre déterministe (évite les interblocages).
  const aggregated = new Map();
  for (const item of body.items) {
    aggregated.set(item.articleId, (aggregated.get(item.articleId) || 0) + item.quantite);
  }
  const items = [...aggregated.entries()]
    .map(([articleId, quantite]) => ({ articleId, quantite }))
    .sort((a, b) => a.articleId - b.articleId);

  const created = await withStockLocks(
    items.map((item) => item.articleId),
    () =>
      withTransaction(async (transaction) => {
        const prepared = [];
        let total = 0;

        for (const item of items) {
          const productResult = await new sql.Request(transaction)
            .input('id', sql.Int, item.articleId)
            .query(
              `SELECT id, ref_the, libelle, prix_unitaire, tva, stock_entrepot, actif
               FROM dbo.article_the WITH (UPDLOCK, HOLDLOCK) WHERE id = @id`,
            );
          const product = productResult.recordset[0];
          if (!product || !product.actif) {
            throw conflict('PRODUIT_INDISPONIBLE', `Le produit #${item.articleId} n’est plus disponible.`, {
              articleId: item.articleId,
            });
          }
          if (product.stock_entrepot < item.quantite) {
            throw conflict(
              'STOCK_INSUFFISANT',
              `Stock insuffisant pour « ${product.libelle} » : ${product.stock_entrepot} disponible(s), ${item.quantite} demandé(s).`,
              { articleId: item.articleId, disponible: product.stock_entrepot, demande: item.quantite },
            );
          }
          const prix = toNumber(product.prix_unitaire);
          total += prix * item.quantite;
          prepared.push({ ...item, product, prix });
        }

        const orderResult = await new sql.Request(transaction)
          .input('clientId', sql.Int, client.id)
          .input('montant', sql.Decimal(12, 2), round2(total))
          .input('adresse', sql.NVarChar(255), adresseLivraison)
          .input('note', sql.NVarChar(500), body.note?.trim() || null)
          .query(
            `INSERT INTO dbo.commande (client_id, montant_total, adresse_livraison, note, mode_source, statut)
             OUTPUT INSERTED.cmd_id
             VALUES (@clientId, @montant, @adresse, @note, N'APP_CLIENT', N'EN_ATTENTE')`,
          );
        const newOrderId = orderResult.recordset[0].cmd_id;

        for (const line of prepared) {
          await new sql.Request(transaction)
            .input('id', sql.Int, line.articleId)
            .input('qty', sql.Int, line.quantite)
            .query(
              `UPDATE dbo.article_the
               SET stock_entrepot = stock_entrepot - @qty, date_maj = SYSUTCDATETIME()
               WHERE id = @id`,
            );
          await new sql.Request(transaction)
            .input('cmdId', sql.Int, newOrderId)
            .input('articleId', sql.Int, line.articleId)
            .input('ref', sql.NVarChar(40), line.product.ref_the)
            .input('libelle', sql.NVarChar(160), line.product.libelle)
            .input('qty', sql.Int, line.quantite)
            .input('prix', sql.Decimal(12, 2), line.prix)
            .input('tva', sql.Decimal(5, 2), toNumber(line.product.tva))
            .query(
              `INSERT INTO dbo.ligne_commande
                 (cmd_id, article_id, ref_article, libelle_article, quantite_commandee, prix_unitaire_applique, tva_appliquee)
               VALUES (@cmdId, @articleId, @ref, @libelle, @qty, @prix, @tva)`,
            );
        }

        return { orderId: newOrderId, total: round2(total) };
      }, 'SERIALIZABLE'),
  );
  const { orderId, total } = created;

  await invalidateCatalog();
  await writeAudit({
    req,
    action: 'COMMANDE_CREEE',
    cible: { type: 'commande', id: orderId },
    details: { nombreLignes: items.length, montantTotal: round2(total), source: 'APP_CLIENT' },
  });
  return getOrderById(orderId);
}

/* ───────────────────────────── Annulation ──────────────────────────────── */

export async function cancelOrder(orderId, req) {
  const id = Number(orderId);
  const order = await getOrderById(id);

  if (req.user.role === 'CLIENT' && order.client.userId !== req.user.id) {
    throw forbidden('Cette commande ne vous appartient pas.');
  }
  if (req.user.role === 'DISTRIBUTEUR') throw forbidden('Seul le client ou un administrateur peut annuler une commande.');

  await withStockLocks(
    order.lignes.map((line) => line.articleId),
    () =>
      withTransaction(async (transaction) => {
        const headerResult = await new sql.Request(transaction)
          .input('id', sql.Int, id)
          .query('SELECT cmd_id, vdrid, statut FROM dbo.commande WITH (UPDLOCK, HOLDLOCK) WHERE cmd_id = @id');
        const header = headerResult.recordset[0];
        if (!header) throw notFound('Commande introuvable');
        if (!['EN_ATTENTE', 'EN_LIVRAISON'].includes(header.statut)) {
          throw conflict('STATUT_NON_ANNULEABLE', 'Cette commande ne peut plus être annulée.');
        }

        const linesResult = await new sql.Request(transaction)
          .input('id', sql.Int, id)
          .query('SELECT article_id, libelle_article, quantite_commandee FROM dbo.ligne_commande WHERE cmd_id = @id');
        for (const line of linesResult.recordset) {
          if (header.statut === 'EN_LIVRAISON') {
            const unload = await new sql.Request(transaction)
              .input('vdrid', sql.NVarChar(30), header.vdrid)
              .input('articleId', sql.Int, line.article_id)
              .input('qty', sql.Int, line.quantite_commandee)
              .query(
                `UPDATE dbo.dist_stock
                 SET quantite_embarquee = quantite_embarquee - @qty, date_maj = SYSUTCDATETIME()
                 WHERE vdrid = @vdrid AND article_id = @articleId AND quantite_embarquee >= @qty`,
              );
            if ((unload.rowsAffected?.[0] ?? 0) === 0) {
              throw conflict(
                'STOCK_MOBILE_INSUFFISANT',
                `Impossible de décharger « ${line.libelle_article} » du véhicule : stock mobile insuffisant.`,
              );
            }
          }
          await new sql.Request(transaction)
            .input('articleId', sql.Int, line.article_id)
            .input('qty', sql.Int, line.quantite_commandee)
            .query(
              `UPDATE dbo.article_the
               SET stock_entrepot = stock_entrepot + @qty, date_maj = SYSUTCDATETIME()
               WHERE id = @articleId`,
            );
        }

        await new sql.Request(transaction)
          .input('id', sql.Int, id)
          .query(
            `UPDATE dbo.commande SET statut = N'ANNULEE', date_annulation = SYSUTCDATETIME() WHERE cmd_id = @id`,
          );
      }, 'SERIALIZABLE'),
  );

  await invalidateCatalog();
  await writeAudit({
    req,
    action: 'COMMANDE_ANNULEE',
    cible: { type: 'commande', id },
    details: { statutPrecedent: order.statut, montantTotal: order.montantTotal },
  });
  return getOrderById(id);
}

/* ───────────────── Prise en charge / affectation à un distributeur ─────── */

async function assignOrClaim(orderId, vdrid, req, mode) {
  const id = Number(orderId);
  const result = await withTransaction(async (transaction) => {
    const headerResult = await new sql.Request(transaction)
      .input('id', sql.Int, id)
      .query('SELECT cmd_id, statut, vdrid FROM dbo.commande WITH (UPDLOCK, HOLDLOCK) WHERE cmd_id = @id');
    const header = headerResult.recordset[0];
    if (!header) throw notFound('Commande introuvable');
    if (header.statut !== 'EN_ATTENTE') {
      throw conflict('COMMANDE_DEJA_PRISE', 'Cette commande a déjà été prise en charge ou annulée.');
    }

    const distResult = await new sql.Request(transaction)
      .input('vdrid', sql.NVarChar(30), vdrid)
      .query(
        `SELECT d.vdrid, d.user_id, d.nom, d.prenom, u.actif
         FROM dbo.distributeur d JOIN dbo.utilisateur u ON u.id = d.user_id WHERE d.vdrid = @vdrid`,
      );
    const dist = distResult.recordset[0];
    if (!dist || !dist.actif) throw notFound('Distributeur introuvable ou inactif');

    if (mode === 'CLAIM') {
      const coverResult = await new sql.Request(transaction)
        .input('id', sql.Int, id)
        .input('vdrid', sql.NVarChar(30), vdrid)
        .query(
          `SELECT COUNT(1) AS nb
           FROM dbo.commande c
           JOIN dbo.client cl ON cl.id = c.client_id
           JOIN dbo.dist_sect ds ON ds.sct_id = cl.secteur_id AND ds.vdrid = @vdrid
           WHERE c.cmd_id = @id`,
        );
      if ((coverResult.recordset[0]?.nb ?? 0) === 0) {
        throw forbidden('Cette commande n’appartient pas à l’un de vos secteurs.');
      }
    }

    const linesResult = await new sql.Request(transaction)
      .input('id', sql.Int, id)
      .query('SELECT article_id, quantite_commandee FROM dbo.ligne_commande WHERE cmd_id = @id ORDER BY article_id');
    for (const line of linesResult.recordset) {
      const updateResult = await new sql.Request(transaction)
        .input('vdrid', sql.NVarChar(30), vdrid)
        .input('articleId', sql.Int, line.article_id)
        .input('qty', sql.Int, line.quantite_commandee)
        .query(
          `UPDATE dbo.dist_stock
           SET quantite_embarquee = quantite_embarquee + @qty, date_maj = SYSUTCDATETIME()
           WHERE vdrid = @vdrid AND article_id = @articleId;
           IF @@ROWCOUNT = 0
             INSERT INTO dbo.dist_stock (vdrid, article_id, quantite_embarquee)
             VALUES (@vdrid, @articleId, @qty);`,
        );
      if (!updateResult) throw new Error('Échec chargement stock');
    }

    await new sql.Request(transaction)
      .input('id', sql.Int, id)
      .input('vdrid', sql.NVarChar(30), vdrid)
      .query(
        `UPDATE dbo.commande SET vdrid = @vdrid, statut = N'EN_LIVRAISON' WHERE cmd_id = @id`,
      );
    return { vdrid };
  }, 'SERIALIZABLE');

  await writeAudit({
    req,
    action: mode === 'CLAIM' ? 'COMMANDE_PRISE_EN_CHARGE' : 'COMMANDE_AFFECTEE',
    cible: { type: 'commande', id },
    details: { vdrid: result.vdrid },
  });
  return getOrderById(id);
}

export async function assignOrderToDistributor(orderId, vdrid, req) {
  return assignOrClaim(orderId, vdrid, req, 'ASSIGN');
}

export async function claimOrderForDistributor(orderId, vdrid, req) {
  return assignOrClaim(orderId, vdrid, req, 'CLAIM');
}

/* ───────────────────────────── Livraison ──────────────────────────────── */

async function getDistributeurByUser(userId) {
  const result = await getRequest()
    .input('uid', sql.Int, userId)
    .query('SELECT vdrid, user_id, nom, prenom FROM dbo.distributeur WHERE user_id = @uid');
  const row = result.recordset[0];
  if (!row) throw forbidden('Profil distributeur introuvable.');
  return row;
}

export async function deliverOrder(orderId, body, req) {
  const id = Number(orderId);
  const dist = await getDistributeurByUser(req.user.id);

  // Identifiants d'articles pour les verrous Redis (lecture préalable non bloquante).
  const preLines = await getRequest()
    .input('id', sql.Int, id)
    .query('SELECT article_id FROM dbo.ligne_commande WHERE cmd_id = @id ORDER BY article_id');

  const txResult = await withStockLocks(
    preLines.recordset.map((row) => row.article_id),
    () =>
      withTransaction(async (transaction) => {
        const headerResult = await new sql.Request(transaction)
          .input('id', sql.Int, id)
          .query(
            `SELECT cmd_id, vdrid, statut, client_id, montant_total
             FROM dbo.commande WITH (UPDLOCK, HOLDLOCK) WHERE cmd_id = @id`,
          );
        const header = headerResult.recordset[0];
        if (!header) throw notFound('Commande introuvable');
        if (header.vdrid !== dist.vdrid) throw forbidden('Cette commande est affectée à un autre distributeur.');
        if (header.statut !== 'EN_LIVRAISON') {
          throw conflict(
            'STATUT_INVALIDE',
            header.statut === 'LIVREE'
              ? 'Cette commande a déjà été livrée.'
              : 'Cette commande doit d’abord être prise en charge avant la livraison.',
          );
        }

        const linesResult = await new sql.Request(transaction)
          .input('id', sql.Int, id)
          .query('SELECT * FROM dbo.ligne_commande WHERE cmd_id = @id ORDER BY article_id');
        const lines = linesResult.recordset;

        // Validation des quantités livrées.
        const deliveryMap = new Map();
        for (const item of body.lignes || []) deliveryMap.set(Number(item.ligneId), Number(item.quantiteLivree));
        const knownIds = new Set(lines.map((line) => line.ligne_id));
        for (const ligneId of deliveryMap.keys()) {
          if (!knownIds.has(ligneId)) throw badRequest(`Ligne de commande inconnue : ${ligneId}`);
        }

        let deliveredTotal = 0;
        const toDeliver = [];
        for (const line of lines) {
          const qty = deliveryMap.get(line.ligne_id) ?? 0;
          if (!Number.isInteger(qty) || qty < 0 || qty > line.quantite_commandee) {
            throw badRequest(
              `Quantité livrée invalide pour « ${line.libelle_article} » (0 à ${line.quantite_commandee}).`,
            );
          }
          if (qty > 0) {
            deliveredTotal += qty * toNumber(line.prix_unitaire_applique);
            toDeliver.push({ line, qty });
          }
        }
        deliveredTotal = round2(deliveredTotal);
        if (toDeliver.length === 0) throw badRequest('Au moins une ligne doit être livrée.');

        const paiement = body.paiement || { montant: 0 };
        const montantPaye = round2(toNumber(paiement.montant ?? 0));
        if (montantPaye < 0 || montantPaye > deliveredTotal + TOLERANCE) {
          throw badRequest(`Le montant encaissé doit être compris entre 0 et ${deliveredTotal.toFixed(2)} DH.`);
        }
        const modePaiement = paiement.modePaiement || 'ESPECES';
        if (montantPaye > 0 && !MODES_PAIEMENT.includes(modePaiement)) {
          throw badRequest(MODE_PAIEMENT_ERREUR);
        }

        for (const { line, qty } of toDeliver) {
          const stockUpdate = await new sql.Request(transaction)
            .input('vdrid', sql.NVarChar(30), dist.vdrid)
            .input('articleId', sql.Int, line.article_id)
            .input('qty', sql.Int, qty)
            .query(
              `UPDATE dbo.dist_stock
               SET quantite_embarquee = quantite_embarquee - @qty, date_maj = SYSUTCDATETIME()
               WHERE vdrid = @vdrid AND article_id = @articleId AND quantite_embarquee >= @qty`,
            );
          if ((stockUpdate.rowsAffected?.[0] ?? 0) === 0) {
            throw conflict(
              'STOCK_MOBILE_INSUFFISANT',
              `Stock mobile insuffisant pour « ${line.libelle_article} » (demandé : ${qty}).`,
              { articleId: line.article_id, libelle: line.libelle_article },
            );
          }
          await new sql.Request(transaction)
            .input('ligneId', sql.Int, line.ligne_id)
            .input('qty', sql.Int, qty)
            .query('UPDATE dbo.ligne_commande SET quantite_livree = @qty WHERE ligne_id = @ligneId');
        }

        const reste = round2(Math.max(0, deliveredTotal - montantPaye));
        if (montantPaye > 0) {
          await new sql.Request(transaction)
            .input('cmdId', sql.Int, id)
            .input('montant', sql.Decimal(12, 2), montantPaye)
            .input('reste', sql.Decimal(12, 2), reste)
            .input('mode', sql.NVarChar(20), modePaiement)
            .query(
              `INSERT INTO dbo.reglement (cmd_id, montant_paye, reste_a_payer, mode_paiement)
               VALUES (@cmdId, @montant, @reste, @mode)`,
            );
        }

        await new sql.Request(transaction)
          .input('id', sql.Int, id)
          .query(`UPDATE dbo.commande SET statut = N'LIVREE', date_livraison = SYSUTCDATETIME() WHERE cmd_id = @id`);

        // Commission acquise = Σ(quantité livrée × montant de la grille pour ce distributeur/article).
        const commissionResult = await new sql.Request(transaction)
          .input('id', sql.Int, id)
          .input('vdrid', sql.NVarChar(30), dist.vdrid)
          .query(
            `SELECT ISNULL(SUM(lc.quantite_livree * ISNULL(cm.montant, 0)), 0) AS commission
             FROM dbo.ligne_commande lc
             LEFT JOIN dbo.commission cm ON cm.vdrid = @vdrid AND cm.article_id = lc.article_id
             WHERE lc.cmd_id = @id`,
          );
        const commissionAcquise = round2(toNumber(commissionResult.recordset[0]?.commission));

        return { montantLivre: deliveredTotal, montantPaye, resteAPayer: reste, commissionAcquise };
      }, 'SERIALIZABLE'),
  );

  // Classement temps réel dans Redis (hors transaction, best-effort).
  await incrementLeaderboard(dist.vdrid, txResult.montantLivre);
  await writeAudit({
    req,
    action: 'COMMANDE_LIVREE',
    cible: { type: 'commande', id },
    details: {
      vdrid: dist.vdrid,
      montantLivre: txResult.montantLivre,
      montantPaye: txResult.montantPaye,
      resteAPayer: txResult.resteAPayer,
      commissionAcquise: txResult.commissionAcquise,
    },
  });

  const order = await getOrderById(id);
  return { order, ...txResult };
}

/* ─────────────────────── Encaissement complémentaire ───────────────────── */

export async function addOrderPayment(orderId, body, req) {
  const id = Number(orderId);
  const dist = await getDistributeurByUser(req.user.id);
  const paiement = body.paiement || body || {};
  const montant = round2(toNumber(paiement.montant));
  const modePaiement = paiement.modePaiement || 'ESPECES';
  if (montant <= 0) throw badRequest('Le montant doit être supérieur à 0.');
  if (!MODES_PAIEMENT.includes(modePaiement)) throw badRequest(MODE_PAIEMENT_ERREUR);

  const summary = await withTransaction(async (transaction) => {
    const headerResult = await new sql.Request(transaction)
      .input('id', sql.Int, id)
      .query('SELECT cmd_id, vdrid, statut FROM dbo.commande WITH (UPDLOCK, HOLDLOCK) WHERE cmd_id = @id');
    const header = headerResult.recordset[0];
    if (!header) throw notFound('Commande introuvable');
    if (header.vdrid !== dist.vdrid) throw forbidden('Cette commande est affectée à un autre distributeur.');
    if (header.statut !== 'LIVREE') throw conflict('STATUT_INVALIDE', 'Seule une commande livrée peut être encaissée.');

    const totalsResult = await new sql.Request(transaction)
      .input('id', sql.Int, id)
      .query(
        `SELECT
           ISNULL((SELECT SUM(quantite_livree * prix_unitaire_applique) FROM dbo.ligne_commande WHERE cmd_id = @id), 0) AS montant_livre,
           ISNULL((SELECT SUM(montant_paye) FROM dbo.reglement WHERE cmd_id = @id), 0) AS total_paye`,
      );
    const montantLivre = round2(toNumber(totalsResult.recordset[0].montant_livre));
    const totalPaye = round2(toNumber(totalsResult.recordset[0].total_paye));
    const outstanding = round2(montantLivre - totalPaye);
    if (outstanding <= TOLERANCE) throw conflict('COMMANDE_DEJA_SOLDEE', 'Cette commande est déjà entièrement réglée.');
    if (montant > outstanding + TOLERANCE) {
      throw badRequest(`Le montant dépasse le solde restant (${outstanding.toFixed(2)} DH).`);
    }
    const reste = round2(Math.max(0, outstanding - montant));
    await new sql.Request(transaction)
      .input('cmdId', sql.Int, id)
      .input('montant', sql.Decimal(12, 2), montant)
      .input('reste', sql.Decimal(12, 2), reste)
      .input('mode', sql.NVarChar(20), modePaiement)
      .query(
        `INSERT INTO dbo.reglement (cmd_id, montant_paye, reste_a_payer, mode_paiement)
         VALUES (@cmdId, @montant, @reste, @mode)`,
      );
    return { montantLivre, totalPaye: round2(totalPaye + montant), resteAPayer: reste };
  }, 'SERIALIZABLE');

  await writeAudit({
    req,
    action: 'REGLEMENT_AJOUTE',
    cible: { type: 'commande', id },
    details: { montantPaye: montant, modePaiement, resteAPayer: summary.resteAPayer, vdrid: dist.vdrid },
  });
  const order = await getOrderById(id);
  return { order, ...summary, montantEncaisse: montant };
}
