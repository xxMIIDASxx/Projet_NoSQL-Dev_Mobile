import { connectMongo, collections, getMongo, isMongoReady } from '../db/mongo.js';

/**
 * Journal d'audit MongoDB (append-only applicatif).
 * N'échoue jamais la requête métier : l'audit est une trace secondaire.
 */
export async function writeAudit({ req, action, acteur, cible, details = {}, statut = 'SUCCESS' }) {
  try {
    if (!isMongoReady()) await connectMongo();
    const db = getMongo();
    const user = acteur || req?.user || null;
    await db.collection(collections.audits).insertOne({
      action,
      acteur: user
        ? { userId: user.id ?? null, email: user.email ?? null, role: user.role ?? null }
        : null,
      cible: cible || null,
      details,
      statut,
      ip: req?.ip || req?.headers?.['x-forwarded-for'] || null,
      method: req?.method || null,
      path: req?.originalUrl || null,
      timestamp: new Date(),
    });
  } catch (error) {
    console.warn(`[audit] écriture ignorée (${action}) : ${error.message}`);
  }
}

/**
 * Historique des synchronisations mobiles (bootstrap / cache) stocké dans MongoDB.
 */
export async function writeSyncLog({ userId, role, type = 'BOOTSTRAP', statut = 'SUCCESS', stats = {}, req }) {
  try {
    if (!isMongoReady()) await connectMongo();
    const db = getMongo();
    await db.collection(collections.syncLogs).insertOne({
      userId,
      role,
      type,
      statut,
      stats,
      appareil: req?.headers?.['x-client-platform'] || 'inconnu',
      timestamp: new Date(),
    });
  } catch (error) {
    console.warn(`[sync-log] écriture ignorée : ${error.message}`);
  }
}

export async function listAuditLogs({ action, acteurId, limit = 50 } = {}) {
  try {
    if (!isMongoReady()) await connectMongo();
    const filter = {};
    if (action) filter.action = action;
    if (acteurId) filter['acteur.userId'] = Number(acteurId);
    return await getMongo()
      .collection(collections.audits)
      .find(filter)
      .sort({ timestamp: -1 })
      .limit(Math.min(Number(limit) || 50, 200))
      .toArray();
  } catch {
    return [];
  }
}

export async function listSyncLogs({ userId, limit = 50 } = {}) {
  try {
    if (!isMongoReady()) await connectMongo();
    const filter = {};
    if (userId) filter.userId = Number(userId);
    return await getMongo()
      .collection(collections.syncLogs)
      .find(filter)
      .sort({ timestamp: -1 })
      .limit(Math.min(Number(limit) || 50, 200))
      .toArray();
  } catch {
    return [];
  }
}
