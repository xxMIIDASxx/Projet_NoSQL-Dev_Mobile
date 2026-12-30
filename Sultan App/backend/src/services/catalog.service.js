import { randomUUID } from 'node:crypto';
import { redisKeys } from '../config.js';
import { connectMongo, collections, getMongo, isMongoReady } from '../db/mongo.js';
import { getRequest, sql, withTransaction } from '../db/sql.js';
import { AppError, forbidden, notFound } from '../utils/errors.js';
import { round2, toNumber } from '../utils/helpers.js';
import { mapProduit } from '../utils/mappers.js';
import { writeAudit } from './audit.service.js';
import { cacheDel, cacheGetJson, cacheSetJson, invalidateCatalog } from './cache.service.js';

const FAMILLES = [
  'Thé Vert', 'Thé à la Menthe', 'Thé Noir', 'Infusions', 'Coffrets',
  'Green Tea', 'Iced Tea', 'Black Tea', 'Packs & Extras',
];
const FICHE_DEFAULTS = {
  accroche: '',
  histoire: '',
  terroir: '',
  notesDegustation: [],
  intensite: null,
  temperatureInfusion: null,
  tempsInfusion: '',
  bienfaits: [],
  conseils: [],
  conservation: '',
  tags: [],
  avis: [],
};

async function ensureMongoDb() {
  try {
    if (!isMongoReady()) await connectMongo();
    return getMongo();
  } catch (error) {
    throw new AppError(503, 'MONGO_UNAVAILABLE', 'MongoDB est momentanément indisponible.', error.message);
  }
}

function cleanString(value, max = 2000) {
  if (value === null || value === undefined) return undefined;
  return String(value).trim().slice(0, max);
}

function cleanStringArray(value, maxItems = 12, maxLength = 200) {
  if (!Array.isArray(value)) return undefined;
  return value
    .map((item) => cleanString(item, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

/** N'accepte que les champs enrichis connus (liste blanche). */
export function sanitizeFiche(input = {}) {
  const out = {};
  if (input.accroche !== undefined) out.accroche = cleanString(input.accroche, 240);
  if (input.histoire !== undefined) out.histoire = cleanString(input.histoire, 2500);
  if (input.terroir !== undefined) out.terroir = cleanString(input.terroir, 300);
  if (input.notesDegustation !== undefined) out.notesDegustation = cleanStringArray(input.notesDegustation, 10, 80);
  if (input.intensite !== undefined) {
    const parsed = Number(input.intensite);
    out.intensite = Number.isFinite(parsed) ? Math.min(5, Math.max(1, Math.round(parsed))) : null;
  }
  if (input.temperatureInfusion !== undefined) {
    const parsed = Number(input.temperatureInfusion);
    out.temperatureInfusion = Number.isFinite(parsed) ? Math.min(100, Math.max(40, Math.round(parsed))) : null;
  }
  if (input.tempsInfusion !== undefined) out.tempsInfusion = cleanString(input.tempsInfusion, 40);
  if (input.bienfaits !== undefined) out.bienfaits = cleanStringArray(input.bienfaits, 8, 120);
  if (input.conseils !== undefined) out.conseils = cleanStringArray(input.conseils, 8, 240);
  if (input.conservation !== undefined) out.conservation = cleanString(input.conservation, 300);
  if (input.tags !== undefined) out.tags = cleanStringArray(input.tags, 10, 40);
  return out;
}

export function sanitizeFicheForApi(fiche) {
  if (!fiche) return null;
  const mapped = mapProduit(
    { id: fiche.articleId, ref_the: fiche.refThe, libelle: fiche.nom, famille: fiche.famille,
      origine: '', conditionnement: '', prix_unitaire: 0, tva: 0, stock_entrepot: 0, actif: false },
    fiche,
  ).fiche;
  return mapped;
}

export function normalizeSearch(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

async function upsertFiche(articleRow, fichePatch) {
  const db = await ensureMongoDb();
  const set = {
    articleId: articleRow.id,
    refThe: articleRow.ref_the,
    nom: articleRow.libelle,
    famille: articleRow.famille,
    origine: articleRow.origine ?? '',
    updatedAt: new Date(),
  };
  if (fichePatch !== undefined) Object.assign(set, sanitizeFiche(fichePatch));

  // Valeurs par défaut à la création uniquement, et jamais en conflit avec $set.
  const setOnInsert = {
    accroche: '',
    histoire: '',
    terroir: '',
    notesDegustation: [],
    intensite: null,
    temperatureInfusion: null,
    tempsInfusion: '',
    bienfaits: [],
    conseils: [],
    conservation: '',
    tags: [],
    avis: [],
    createdAt: new Date(),
  };
  for (const key of Object.keys(set)) delete setOnInsert[key];

  await db.collection(collections.fiches).updateOne(
    { articleId: articleRow.id },
    { $set: set, $setOnInsert: setOnInsert },
    { upsert: true },
  );
}

async function fetchFichesMap(articleIds) {
  if (!articleIds.length) return new Map();
  try {
    if (!isMongoReady()) await connectMongo();
    const docs = await getMongo()
      .collection(collections.fiches)
      .find({ articleId: { $in: articleIds } })
      .toArray();
    return new Map(docs.map((doc) => [doc.articleId, doc]));
  } catch {
    return new Map();
  }
}

async function loadMergedCatalog() {
  const result = await getRequest().query(
    `SELECT id, ref_the, libelle, famille, origine, conditionnement, poids_grammes, prix_unitaire,
            tva, stock_entrepot, image_url, actif, date_creation, date_maj
     FROM dbo.article_the WHERE actif = 1 ORDER BY famille, libelle, id`,
  );
  const rows = result.recordset;
  const fiches = await fetchFichesMap(rows.map((row) => row.id));
  return rows.map((row) => mapProduit(row, fiches.get(row.id) ?? null));
}

/**
 * Catalogue : cache-aside Redis → SQL Server (prix, stocks, TVA) + fiches MongoDB.
 * @param {{search?: string, famille?: string, disponible?: boolean}} filters
 */
export async function getCatalog(filters = {}) {
  const key = redisKeys.catalog();
  let base = await cacheGetJson(key);
  let cacheHit = Boolean(base);
  if (!base) {
    base = await loadMergedCatalog();
    await cacheSetJson(key, base);
  }

  const search = normalizeSearch(filters.search);
  let items = base;
  if (filters.famille && filters.famille !== 'Toutes') {
    const target = normalizeSearch(filters.famille);
    items = items.filter((item) => normalizeSearch(item.famille) === target);
  }
  if (filters.disponible === true) items = items.filter((item) => item.disponible);
  if (filters.disponible === false) items = items.filter((item) => !item.disponible);
  if (search) {
    items = items.filter((item) => {
      const haystack = normalizeSearch(
        [item.libelle, item.refThe, item.famille, item.origine, item.conditionnement, ...(item.fiche?.tags ?? []), item.fiche?.accroche]
          .filter(Boolean)
          .join(' '),
      );
      return haystack.includes(search);
    });
  }

  const familles = [...new Set(base.map((item) => item.famille))];
  return { items, total: items.length, familles, cacheHit };
}

/** Catalogue complet pour l'administration (inclut les produits désactivés). */
export async function listProductsAdmin() {
  const result = await getRequest().query(
    `SELECT id, ref_the, libelle, famille, origine, conditionnement, poids_grammes, prix_unitaire,
            tva, stock_entrepot, image_url, actif, date_creation, date_maj
     FROM dbo.article_the ORDER BY actif DESC, famille, libelle`,
  );
  const rows = result.recordset;
  const fiches = await fetchFichesMap(rows.map((row) => row.id));
  return rows.map((row) => ({
    ...mapProduit(row, fiches.get(row.id) ?? null),
    stockMobileTotal: 0,
  }));
}

export async function getProductById(articleId) {
  const result = await getRequest()
    .input('id', sql.Int, Number(articleId))
    .query(
      `SELECT id, ref_the, libelle, famille, origine, conditionnement, poids_grammes, prix_unitaire,
              tva, stock_entrepot, image_url, actif, date_creation, date_maj
       FROM dbo.article_the WHERE id = @id`,
    );
  const row = result.recordset[0];
  if (!row) throw notFound('Produit introuvable');
  let fiche = null;
  try {
    if (!isMongoReady()) await connectMongo();
    fiche = await getMongo().collection(collections.fiches).findOne({ articleId: row.id });
  } catch {
    fiche = null;
  }
  return mapProduit(row, fiche);
}

function readProductInput(body) {
  return {
    refThe: body.refThe,
    libelle: body.libelle,
    famille: body.famille,
    origine: body.origine ?? null,
    conditionnement: body.conditionnement,
    poidsGrammes: body.poidsGrammes ?? null,
    prixUnitaire: round2(toNumber(body.prixUnitaire)),
    tva: round2(toNumber(body.tva, 10)),
    stockEntrepot: Number(body.stockEntrepot ?? 0),
    imageUrl: body.imageUrl ?? null,
    actif: body.actif ?? true,
  };
}

export async function createProduct(body, req) {
  const p = readProductInput(body);
  let inserted;
  try {
    inserted = await withTransaction(async (transaction) => {
      const result = await new sql.Request(transaction)
        .input('refThe', sql.NVarChar(40), p.refThe)
        .input('libelle', sql.NVarChar(160), p.libelle)
        .input('famille', sql.NVarChar(60), p.famille)
        .input('origine', sql.NVarChar(120), p.origine)
        .input('conditionnement', sql.NVarChar(100), p.conditionnement)
        .input('poidsGrammes', sql.Int, p.poidsGrammes)
        .input('prixUnitaire', sql.Decimal(12, 2), p.prixUnitaire)
        .input('tva', sql.Decimal(5, 2), p.tva)
        .input('stockEntrepot', sql.Int, p.stockEntrepot)
        .input('imageUrl', sql.NVarChar(500), p.imageUrl)
        .input('actif', sql.Bit, p.actif)
        .query(
          `INSERT INTO dbo.article_the
             (ref_the, libelle, famille, origine, conditionnement, poids_grammes, prix_unitaire, tva, stock_entrepot, image_url, actif)
           OUTPUT INSERTED.*
           VALUES (@refThe, @libelle, @famille, @origine, @conditionnement, @poidsGrammes, @prixUnitaire, @tva, @stockEntrepot, @imageUrl, @actif)`,
        );
      const row = result.recordset[0];
      // Si MongoDB échoue, la transaction SQL est annulée : pas de fiche orpheline.
      await upsertFiche(row, body.fiche ?? {});
      return row;
    });
  } catch (error) {
    if (error?.number === 2627 || error?.number === 2601) {
      throw new AppError(409, 'REF_EXISTANTE', 'Cette référence produit existe déjà.');
    }
    throw error;
  }

  await invalidateCatalog(inserted.id);
  await writeAudit({
    req,
    action: 'PRODUIT_CREE',
    cible: { type: 'article_the', id: inserted.id, libelle: inserted.libelle },
    details: { refThe: inserted.ref_the, prixUnitaire: p.prixUnitaire, stockInitial: p.stockEntrepot },
  });
  return getProductById(inserted.id);
}

export async function updateProduct(articleId, body, req) {
  const id = Number(articleId);
  const existing = await getRequest().input('id', sql.Int, id).query('SELECT * FROM dbo.article_the WHERE id = @id');
  if (!existing.recordset[0]) throw notFound('Produit introuvable');

  const fields = [];
  const inputs = [];
  const add = (column, type, value) => {
    if (value === undefined) return;
    // Préfixe volontairement distinct de « p1, p2… » (noms réservés par msnodesqlv8).
    const param = `val${inputs.length}`;
    fields.push(`${column} = @${param}`);
    inputs.push({ name: param, type, value });
  };

  if (body.refThe !== undefined) add('ref_the', sql.NVarChar(40), body.refThe);
  if (body.libelle !== undefined) add('libelle', sql.NVarChar(160), body.libelle);
  if (body.famille !== undefined) add('famille', sql.NVarChar(60), body.famille);
  if (body.origine !== undefined) add('origine', sql.NVarChar(120), body.origine);
  if (body.conditionnement !== undefined) add('conditionnement', sql.NVarChar(100), body.conditionnement);
  if (body.poidsGrammes !== undefined) add('poids_grammes', sql.Int, body.poidsGrammes);
  if (body.prixUnitaire !== undefined) add('prix_unitaire', sql.Decimal(12, 2), round2(toNumber(body.prixUnitaire)));
  if (body.tva !== undefined) add('tva', sql.Decimal(5, 2), round2(toNumber(body.tva)));
  if (body.imageUrl !== undefined) add('image_url', sql.NVarChar(500), body.imageUrl);
  if (body.actif !== undefined) add('actif', sql.Bit, Boolean(body.actif));
  fields.push('date_maj = SYSUTCDATETIME()');

  let updated;
  try {
    updated = await withTransaction(async (transaction) => {
      const request = new sql.Request(transaction).input('id', sql.Int, id);
      inputs.forEach((input) => request.input(input.name, input.type, input.value));
      const result = await request.query(
        `UPDATE dbo.article_the SET ${fields.join(', ')} OUTPUT INSERTED.* WHERE id = @id`,
      );
      const row = result.recordset[0];
      await upsertFiche(row, body.fiche);
      return row;
    });
  } catch (error) {
    if (error?.number === 2627 || error?.number === 2601) {
      throw new AppError(409, 'REF_EXISTANTE', 'Cette référence produit existe déjà.');
    }
    throw error;
  }

  await invalidateCatalog(id);
  await writeAudit({
    req,
    action: 'PRODUIT_MODIFIE',
    cible: { type: 'article_the', id },
    details: { champs: Object.keys(body).filter((key) => key !== 'fiche'), ficheModifiee: body.fiche !== undefined },
  });
  return getProductById(id);
}

export async function deactivateProduct(articleId, req) {
  const id = Number(articleId);
  const result = await getRequest()
    .input('id', sql.Int, id)
    .query('UPDATE dbo.article_the SET actif = 0, date_maj = SYSUTCDATETIME() OUTPUT INSERTED.id WHERE id = @id');
  if (!result.recordset[0]) throw notFound('Produit introuvable');
  await invalidateCatalog(id);
  await writeAudit({ req, action: 'PRODUIT_DESACTIVE', cible: { type: 'article_the', id } });
  return getProductById(id);
}

/** Avis client vérifié : réservé aux clients ayant reçu l'article dans une commande LIVREE. */
export async function addProductReview(articleId, body, req) {
  const id = Number(articleId);
  const product = await getProductById(id);

  const purchase = await getRequest()
    .input('uid', sql.Int, req.user.id)
    .input('aid', sql.Int, id)
    .query(
      `SELECT TOP 1 cl.id AS client_id, cl.nom_commerce, u.nom_complet
       FROM dbo.commande c
       JOIN dbo.client cl ON cl.id = c.client_id
       JOIN dbo.utilisateur u ON u.id = cl.user_id
       JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
       WHERE cl.user_id = @uid AND c.statut = N'LIVREE' AND lc.article_id = @aid AND lc.quantite_livree > 0
       ORDER BY c.date_livraison DESC`,
    );
  const buyer = purchase.recordset[0];
  if (!buyer) {
    throw forbidden('Les avis sont réservés aux clients ayant reçu ce thé dans une commande livrée.');
  }

  const db = await ensureMongoDb();
  const review = {
    id: randomUUID(),
    clientId: buyer.client_id,
    userId: req.user.id,
    auteur: buyer.nom_commerce || buyer.nom_complet,
    note: Number(body.note),
    commentaire: String(body.commentaire ?? '').trim().slice(0, 800),
    date: new Date(),
  };
  const { avis: _avis, ...ficheDefaultsWithoutAvis } = FICHE_DEFAULTS;
  await db.collection(collections.fiches).updateOne(
    { articleId: id },
    {
      $set: {
        refThe: product.refThe,
        nom: product.libelle,
        famille: product.famille,
        updatedAt: new Date(),
      },
      $setOnInsert: { ...ficheDefaultsWithoutAvis, articleId: id, createdAt: new Date() },
      $push: { avis: review },
    },
    { upsert: true },
  );
  await invalidateCatalog(id);
  await writeAudit({
    req,
    action: 'AVIS_AJOUTE',
    cible: { type: 'article_the', id },
    details: { note: review.note, avisId: review.id },
  });
  return getProductById(id);
}

export { FAMILLES, cacheDel, cacheGetJson };
