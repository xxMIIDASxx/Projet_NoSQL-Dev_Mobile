import { getRequest, sql, withTransaction } from '../db/sql.js';
import { badRequest, notFound } from '../utils/errors.js';
import { monthRange, round2, toNumber } from '../utils/helpers.js';
import { writeAudit } from './audit.service.js';

const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

async function loadDistributeur(vdrid) {
  const result = await getRequest()
    .input('vdrid', sql.NVarChar(30), vdrid)
    .query(
      `SELECT d.vdrid, d.user_id, d.nom, d.prenom, d.telephone, d.matricule_vehicule, d.objectif_mensuel,
              d.plafond_credit, d.statut_tournee, d.date_creation, u.email, u.actif
       FROM dbo.distributeur d JOIN dbo.utilisateur u ON u.id = d.user_id WHERE d.vdrid = @vdrid`,
    );
  const row = result.recordset[0];
  if (!row) throw notFound('Distributeur introuvable');
  return row;
}

/** Grille de commissions + réalisations du mois pour un distributeur. */
export async function getDistributorCommissions(vdrid, month) {
  const dist = await loadDistributeur(vdrid);
  const { start, end, label } = monthRange(month);

  const [monthResult, detailResult, allTimeResult, gridResult] = await Promise.all([
    getRequest()
      .input('vdrid', sql.NVarChar(30), vdrid)
      .input('start', sql.DateTime2, start)
      .input('end', sql.DateTime2, end)
      .query(
        `SELECT ISNULL(SUM(lc.quantite_livree * lc.prix_unitaire_applique), 0) AS ca,
                COUNT(DISTINCT c.cmd_id) AS livraisons
         FROM dbo.commande c
         JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
         WHERE c.vdrid = @vdrid AND c.statut = N'LIVREE'
           AND c.date_livraison >= @start AND c.date_livraison < @end`,
      ),
    getRequest()
      .input('vdrid', sql.NVarChar(30), vdrid)
      .input('start', sql.DateTime2, start)
      .input('end', sql.DateTime2, end)
      .query(
        `SELECT lc.article_id, MAX(lc.libelle_article) AS libelle, MAX(lc.ref_article) AS ref_the,
                SUM(lc.quantite_livree) AS quantite_livree,
                SUM(lc.quantite_livree * lc.prix_unitaire_applique) AS chiffre_affaires,
                MAX(ISNULL(cm.montant, 0)) AS montant_unitaire,
                SUM(lc.quantite_livree * ISNULL(cm.montant, 0)) AS commission
         FROM dbo.commande c
         JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
         LEFT JOIN dbo.commission cm ON cm.vdrid = c.vdrid AND cm.article_id = lc.article_id
         WHERE c.vdrid = @vdrid AND c.statut = N'LIVREE' AND lc.quantite_livree > 0
           AND c.date_livraison >= @start AND c.date_livraison < @end
         GROUP BY lc.article_id
         ORDER BY commission DESC, lc.article_id`,
      ),
    getRequest()
      .input('vdrid', sql.NVarChar(30), vdrid)
      .query(
        `SELECT ISNULL(SUM(lc.quantite_livree * ISNULL(cm.montant, 0)), 0) AS commission_totale
         FROM dbo.commande c
         JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
         LEFT JOIN dbo.commission cm ON cm.vdrid = c.vdrid AND cm.article_id = lc.article_id
         WHERE c.vdrid = @vdrid AND c.statut = N'LIVREE' AND lc.quantite_livree > 0`,
      ),
    getRequest()
      .input('vdrid', sql.NVarChar(30), vdrid)
      .query(
        `SELECT a.id AS article_id, a.ref_the, a.libelle, a.famille, a.prix_unitaire, a.actif,
                ISNULL(cm.montant, 0) AS montant
         FROM dbo.article_the a
         LEFT JOIN dbo.commission cm ON cm.article_id = a.id AND cm.vdrid = @vdrid
         WHERE a.actif = 1 OR cm.id IS NOT NULL
         ORDER BY a.famille, a.libelle`,
      ),
  ]);

  const chiffreAffaires = round2(toNumber(monthResult.recordset[0]?.ca));
  const detail = detailResult.recordset.map((row) => ({
    articleId: row.article_id,
    refThe: row.ref_the,
    libelle: row.libelle,
    quantiteLivree: row.quantite_livree,
    chiffreAffaires: round2(toNumber(row.chiffre_affaires)),
    montantUnitaire: round2(toNumber(row.montant_unitaire)),
    commission: round2(toNumber(row.commission)),
  }));
  const commissionsMensuelles = round2(detail.reduce((sum, line) => sum + line.commission, 0));
  const objectif = toNumber(dist.objectif_mensuel);

  return {
    mois: label,
    distributeur: {
      vdrid: dist.vdrid,
      nom: dist.nom,
      prenom: dist.prenom,
      objectifMensuel: objectif,
      matriculeVehicule: dist.matricule_vehicule,
      statutTournee: dist.statut_tournee,
    },
    chiffreAffairesMois: chiffreAffaires,
    objectifMensuel: objectif,
    progression: pct(chiffreAffaires, objectif),
    resteAObjectif: round2(Math.max(0, objectif - chiffreAffaires)),
    commissionsMensuelles,
    commissionTotale: round2(toNumber(allTimeResult.recordset[0]?.commission_totale)),
    nombreLivraisons: monthResult.recordset[0]?.livraisons ?? 0,
    detail,
    grille: gridResult.recordset.map((row) => ({
      articleId: row.article_id,
      refThe: row.ref_the,
      libelle: row.libelle,
      famille: row.famille,
      prixUnitaire: round2(toNumber(row.prix_unitaire)),
      montant: round2(toNumber(row.montant)),
      actif: Boolean(row.actif),
    })),
  };
}

/** Remplace la grille de commissions d'un distributeur (transaction). */
export async function setCommissionGrid(vdrid, items, req) {
  const dist = await loadDistributeur(vdrid);
  const clean = new Map();
  for (const item of items) {
    if (item.montant !== undefined && item.montant !== null) {
      clean.set(Number(item.articleId), round2(Math.max(0, toNumber(item.montant))));
    }
  }
  const ids = [...clean.keys()];
  if (ids.length) {
    const request = getRequest();
    ids.forEach((id, index) => request.input(`id${index}`, sql.Int, id));
    const existing = await request.query(
      `SELECT id FROM dbo.article_the WHERE id IN (${ids.map((_, index) => `@id${index}`).join(',')})`,
    );
    if (existing.recordset.length !== ids.length) {
      throw badRequest('Un ou plusieurs identifiants d’article sont inconnus.');
    }
  }

  await withTransaction(async (transaction) => {
    await new sql.Request(transaction)
      .input('vdrid', sql.NVarChar(30), vdrid)
      .query('DELETE FROM dbo.commission WHERE vdrid = @vdrid');
    for (const [articleId, montant] of clean.entries()) {
      if (montant <= 0) continue;
      await new sql.Request(transaction)
        .input('vdrid', sql.NVarChar(30), vdrid)
        .input('articleId', sql.Int, articleId)
        .input('montant', sql.Decimal(12, 2), montant)
        .query('INSERT INTO dbo.commission (vdrid, article_id, montant) VALUES (@vdrid, @articleId, @montant)');
    }
  });

  await writeAudit({
    req,
    action: 'GRILLE_COMMISSIONS_MODIFIEE',
    cible: { type: 'distributeur', id: vdrid },
    details: { lignes: clean.size, totalTheorique: round2([...clean.values()].reduce((a, b) => a + b, 0)) },
  });
  return getDistributorCommissions(vdrid, monthRange().label);
}

/** Synthèse des commissions acquises par tous les distributeurs (admin). */
export async function getAllCommissions({ month, vdrid } = {}) {
  const range = month ? monthRange(month) : null;
  const conditions = [`c.statut = N'LIVREE'`, 'lc.quantite_livree > 0'];
  const inputs = [];
  if (vdrid) {
    conditions.push('c.vdrid = @vdrid');
    inputs.push(['vdrid', sql.NVarChar(30), vdrid]);
  }
  if (range) {
    conditions.push('c.date_livraison >= @start AND c.date_livraison < @end');
    inputs.push(['start', sql.DateTime2, range.start]);
    inputs.push(['end', sql.DateTime2, range.end]);
  }
  const request = getRequest();
  inputs.forEach(([name, type, value]) => request.input(name, type, value));
  const result = await request.query(
    `SELECT c.vdrid, d.nom, d.prenom, d.objectif_mensuel,
            ISNULL(SUM(lc.quantite_livree * lc.prix_unitaire_applique), 0) AS chiffre_affaires,
            ISNULL(SUM(lc.quantite_livree * ISNULL(cm.montant, 0)), 0) AS commission,
            COUNT(DISTINCT c.cmd_id) AS livraisons
     FROM dbo.commande c
     JOIN dbo.distributeur d ON d.vdrid = c.vdrid
     JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
     LEFT JOIN dbo.commission cm ON cm.vdrid = c.vdrid AND cm.article_id = lc.article_id
     WHERE ${conditions.join(' AND ')}
     GROUP BY c.vdrid, d.nom, d.prenom, d.objectif_mensuel
     ORDER BY commission DESC`,
  );
  return result.recordset.map((row) => ({
    vdrid: row.vdrid,
    nom: row.nom,
    prenom: row.prenom,
    chiffreAffaires: round2(toNumber(row.chiffre_affaires)),
    commission: round2(toNumber(row.commission)),
    livraisons: row.livraisons,
    objectifMensuel: toNumber(row.objectif_mensuel),
  }));
}
