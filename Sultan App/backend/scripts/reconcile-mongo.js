/**
 * Réconciliation polyglotte Sultan Tea :
 *   1. SQL Server (source de vérité) → MongoDB : crée les fiches manquantes, resynchronise
 *      les dénormalisations (référence, nom, famille, origine) et signale les fiches orphelines.
 *   2. SQL Server → Redis : reconstruit les classements distributeurs (global + par mois)
 *      et invalide le cache catalogue.
 *
 *   npm run db:reconcile
 */
import { closeSql, connectSql, getRequest } from '../src/db/sql.js';
import { closeMongo, collections, connectMongo, getMongo } from '../src/db/mongo.js';
import { closeRedis, connectRedis, getRedis, isRedisReady } from '../src/db/redis.js';
import { invalidateCatalog } from '../src/services/cache.service.js';
import { redisKeys } from '../src/config.js';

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

async function reconcileFiches() {
  const products = (
    await getRequest().query('SELECT id, ref_the, libelle, famille, origine FROM dbo.article_the ORDER BY id')
  ).recordset;
  const fiches = getMongo().collection(collections.fiches);
  const validIds = new Set(products.map((p) => p.id));
  let created = 0;
  let updated = 0;

  for (const product of products) {
    const existing = await fiches.findOne({ articleId: product.id });
    if (!existing) {
      await fiches.updateOne(
        { articleId: product.id },
        {
          $setOnInsert: {
            ...FICHE_DEFAULTS,
            articleId: product.id,
            createdAt: new Date(),
          },
          $set: {
            refThe: product.ref_the,
            nom: product.libelle,
            famille: product.famille,
            origine: product.origine ?? '',
            updatedAt: new Date(),
          },
        },
        { upsert: true },
      );
      created += 1;
    } else {
      const changed =
        existing.refThe !== product.ref_the ||
        existing.nom !== product.libelle ||
        existing.famille !== product.famille ||
        (existing.origine ?? '') !== (product.origine ?? '');
      if (changed) {
        await fiches.updateOne(
          { articleId: product.id },
          {
            $set: {
              refThe: product.ref_the,
              nom: product.libelle,
              famille: product.famille,
              origine: product.origine ?? '',
              updatedAt: new Date(),
            },
          },
        );
        updated += 1;
      }
    }
  }

  // Les fiches orphelines (article supprimé physiquement ou base SQL réinitialisée) sont purgées.
  const all = await fiches.find({}, { projection: { articleId: 1 } }).toArray();
  const orphanIds = all.filter((doc) => !validIds.has(doc.articleId)).map((doc) => doc.articleId);
  let deletedOrphans = 0;
  if (orphanIds.length) {
    const removed = await fiches.deleteMany({ articleId: { $in: orphanIds } });
    deletedOrphans = removed.deletedCount;
  }
  return { total: products.length, created, updated, deletedOrphans };
}

async function rebuildLeaderboards() {
  if (!isRedisReady()) return { ok: false, reason: 'Redis indisponible' };
  const rows = (
    await getRequest().query(
      `SELECT c.vdrid, FORMAT(c.date_livraison, 'yyyy-MM') AS mois,
              SUM(lc.quantite_livree * lc.prix_unitaire_applique) AS ca
       FROM dbo.commande c
       JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
       WHERE c.statut = N'LIVREE' AND c.vdrid IS NOT NULL
       GROUP BY c.vdrid, FORMAT(c.date_livraison, 'yyyy-MM')`,
    )
  ).recordset;
  const redis = getRedis();
  const months = [...new Set(rows.map((row) => row.mois))];
  const keys = [redisKeys.leaderboard('all'), ...months.map((month) => redisKeys.leaderboard(month))];
  await redis.del(...keys);
  for (const row of rows) {
    await redis.zincrby(redisKeys.leaderboard('all'), Number(row.ca), row.vdrid);
    await redis.zincrby(redisKeys.leaderboard(row.mois), Number(row.ca), row.vdrid);
    await redis.expire(redisKeys.leaderboard(row.mois), 60 * 60 * 24 * 400);
  }
  return { ok: true, entries: rows.length, months: months.length };
}

async function main() {
  await connectSql();
  await connectMongo();
  await connectRedis();
  try {
    const fiches = await reconcileFiches();
    const leaderboards = await rebuildLeaderboards();
    await invalidateCatalog();
    console.log('[reconcile] MongoDB fiches :', JSON.stringify(fiches));
    console.log('[reconcile] Redis classements :', JSON.stringify(leaderboards));
    console.log('[reconcile] Cache catalogue invalidé.');
  } finally {
    await Promise.allSettled([closeSql(), closeMongo(), closeRedis()]);
  }
}

main().catch((error) => {
  console.error('[reconcile] Échec :', error.message || error);
  process.exit(1);
});
