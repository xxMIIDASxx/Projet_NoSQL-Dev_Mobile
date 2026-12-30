/**
 * Importe (upsert) le catalogue officiel Sultan Tea dans SQL Server + MongoDB
 * à partir de catalog/sultantea-catalogue.html et des photos officielles
 * (flux Shopify mis en cache dans catalog/sultantea-shopify-products.json).
 *
 * Usage : npm run catalog:import-html [-- --dry-run] [-- --reset-stock] [-- --refresh-photos]
 *   --dry-run         valide le catalogue et les photos sans toucher aux bases
 *   --reset-stock     remet le stock entrepôt à 1 (disponible) / 0 (rupture) pour les produits importés
 *   --refresh-photos  retente le téléchargement du flux photos officiel avant import
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closeSql, connectSql, getPool, sql, withTransaction } from '../src/db/sql.js';
import { closeMongo, collections, connectMongo, getMongo } from '../src/db/mongo.js';
import { invalidateCatalog } from '../src/services/cache.service.js';
import {
  buildCatalogEntries,
  HTML_CATALOG_PATH,
  parsePhotoFeed,
  PHOTO_FEED_PATH,
} from './lib/html-catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const PHOTO_FEED_URL =
  'https://r.jina.ai/https://sultantea.com/en/collections/all/products.json?limit=250';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const resetStock = args.includes('--reset-stock');
const refreshPhotos = args.includes('--refresh-photos');

function argValue(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? path.resolve(args[index + 1]) : fallback;
}

async function loadShopProducts() {
  const photosPath = argValue('--photos', path.join(ROOT, PHOTO_FEED_PATH));
  if (refreshPhotos) {
    try {
      const response = await fetch(PHOTO_FEED_URL, {
        headers: { Accept: 'text/plain', 'User-Agent': 'SultanTeaCatalogImporter/2.0' },
        signal: AbortSignal.timeout(45000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const products = parsePhotoFeed(await response.text());
      await writeFile(photosPath, `${JSON.stringify({ products }, null, 2)}\n`, 'utf8');
      console.log(`[catalog:import-html] Flux photos actualisé (${products.length} produits).`);
      return products;
    } catch (error) {
      console.warn(
        `[catalog:import-html] Actualisation du flux photos impossible (${error.message}) — utilisation du cache local.`,
      );
    }
  }
  return parsePhotoFeed(await readFile(photosPath, 'utf8'));
}

function buildFicheDocument(product, articleId, now) {
  return {
    articleId,
    refThe: product.refThe,
    nom: product.libelle,
    famille: product.famille,
    origine: product.origine,
    accroche: product.fiche.accroche,
    histoire: product.fiche.histoire,
    terroir: product.fiche.terroir,
    notesDegustation: product.fiche.notesDegustation,
    intensite: product.fiche.intensite,
    temperatureInfusion: product.fiche.temperatureInfusion,
    tempsInfusion: product.fiche.tempsInfusion,
    bienfaits: product.fiche.bienfaits,
    conseils: product.fiche.conseils,
    conservation: product.fiche.conservation,
    tags: product.fiche.tags,
    updatedAt: now,
  };
}

async function importSql(products) {
  let inserted = 0;
  let updated = 0;
  await withTransaction(async (transaction) => {
    for (const product of products) {
      const existing = await new sql.Request(transaction)
        .input('ref', sql.NVarChar(40), product.refThe)
        .query('SELECT id FROM dbo.article_the WHERE ref_the = @ref');
      if (existing.recordset[0]) {
        const update = new sql.Request(transaction)
          .input('id', sql.Int, existing.recordset[0].id)
          .input('libelle', sql.NVarChar(160), product.libelle)
          .input('famille', sql.NVarChar(60), product.famille)
          .input('origine', sql.NVarChar(120), product.origine)
          .input('conditionnement', sql.NVarChar(100), product.conditionnement)
          .input('poids', sql.Int, product.poidsGrammes)
          .input('prix', sql.Decimal(12, 2), product.prixUnitaire)
          .input('tva', sql.Decimal(5, 2), product.tva)
          .input('imageUrl', sql.NVarChar(500), product.imageUrl);
        let stockSql = '';
        if (resetStock) {
          update.input('stock', sql.Int, product.statut === 'out' ? 0 : 1);
          stockSql = ', stock_entrepot = @stock';
        }
        await update.query(
          `UPDATE dbo.article_the
           SET libelle = @libelle, famille = @famille, origine = @origine,
               conditionnement = @conditionnement, poids_grammes = @poids,
               prix_unitaire = @prix, tva = @tva, image_url = @imageUrl, actif = 1,
               date_maj = SYSUTCDATETIME()${stockSql}
           WHERE id = @id`,
        );
        updated += 1;
        continue;
      }

      await new sql.Request(transaction)
        .input('ref', sql.NVarChar(40), product.refThe)
        .input('libelle', sql.NVarChar(160), product.libelle)
        .input('famille', sql.NVarChar(60), product.famille)
        .input('origine', sql.NVarChar(120), product.origine)
        .input('conditionnement', sql.NVarChar(100), product.conditionnement)
        .input('poids', sql.Int, product.poidsGrammes)
        .input('prix', sql.Decimal(12, 2), product.prixUnitaire)
        .input('tva', sql.Decimal(5, 2), product.tva)
        .input('stock', sql.Int, product.statut === 'out' ? 0 : 1)
        .input('imageUrl', sql.NVarChar(500), product.imageUrl)
        .query(
          `INSERT INTO dbo.article_the
             (ref_the, libelle, famille, origine, conditionnement, poids_grammes,
              prix_unitaire, tva, stock_entrepot, image_url, actif)
           VALUES
             (@ref, @libelle, @famille, @origine, @conditionnement, @poids,
              @prix, @tva, @stock, @imageUrl, 1)`,
        );
      inserted += 1;
    }
  });

  const rows = await getPool().request().query('SELECT id, ref_the FROM dbo.article_the');
  return { inserted, updated, idsByRef: new Map(rows.recordset.map((row) => [row.ref_the, row.id])) };
}

async function upsertFiches(products, idsByRef) {
  const fiches = getMongo().collection(collections.fiches);
  const now = new Date();
  let touched = 0;
  for (const product of products) {
    const articleId = idsByRef.get(product.refThe);
    const fiche = buildFicheDocument(product, articleId, now);
    const existing = await fiches.findOne({ $or: [{ articleId }, { refThe: product.refThe }] });
    if (existing) {
      await fiches.updateOne({ _id: existing._id }, { $set: fiche });
    } else {
      await fiches.insertOne({ ...fiche, avis: [], createdAt: now });
    }
    touched += 1;
  }
  return touched;
}

async function main() {
  const htmlPath = argValue('--html', path.join(ROOT, HTML_CATALOG_PATH));
  const html = await readFile(htmlPath, 'utf8');
  const shopProducts = await loadShopProducts();
  const products = buildCatalogEntries(html, shopProducts);
  const outOfStock = products.filter((product) => product.statut === 'out').length;

  if (dryRun) {
    console.log(
      `[catalog:import-html] Validation OK : ${products.length} produits (${outOfStock} en rupture) et leurs photos officielles. Aucune base modifiée.`,
    );
    return;
  }

  let result;
  let fichesUpdated = 0;
  await connectSql();
  try {
    result = await importSql(products);
    try {
      await connectMongo();
      fichesUpdated = await upsertFiches(products, result.idsByRef);
    } catch (error) {
      console.warn(`[catalog:import-html] Fiches MongoDB non mises à jour : ${error.message}`);
    }
  } finally {
    await Promise.allSettled([closeSql(), closeMongo()]);
  }
  await invalidateCatalog();
  console.log(
    `[catalog:import-html] ${products.length} produits importés (${result.inserted} ajoutés, ${result.updated} mis à jour), ${outOfStock} en rupture, ${fichesUpdated} fiche(s) MongoDB synchronisée(s).`,
  );
  console.log(
    resetStock
      ? '[catalog:import-html] Stock réinitialisé : 1 pour les produits disponibles, 0 pour les ruptures.'
      : '[catalog:import-html] Stock existant conservé ; les nouveaux produits sont créés avec 1 (disponible) ou 0 (rupture).',
  );
}

main().catch((error) => {
  console.error('[catalog:import-html] Échec :', error);
  process.exit(1);
});
