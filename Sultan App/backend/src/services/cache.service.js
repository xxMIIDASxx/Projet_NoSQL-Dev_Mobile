import { randomUUID } from 'node:crypto';
import { config, redisKeys } from '../config.js';
import { getRedis, isRedisReady } from '../db/redis.js';
import { AppError } from '../utils/errors.js';

/* ───────────────────────── Cache JSON (catalogue) ───────────────────────── */

export async function cacheGetJson(key) {
  if (!isRedisReady()) return null;
  try {
    const raw = await getRedis().get(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function cacheSetJson(key, value, ttlSeconds = config.redis.catalogTtlSeconds) {
  if (!isRedisReady()) return false;
  try {
    await getRedis().set(key, JSON.stringify(value), 'EX', ttlSeconds);
    return true;
  } catch {
    return false;
  }
}

export async function cacheDel(...keys) {
  if (!isRedisReady() || keys.length === 0) return 0;
  try {
    return await getRedis().del(...keys);
  } catch {
    return 0;
  }
}

export async function invalidateCatalog(productId) {
  const keys = [redisKeys.catalog()];
  if (productId !== undefined && productId !== null) keys.push(redisKeys.product(productId));
  return cacheDel(...keys);
}

/* ───────────────────── Liste de révocation JWT (Redis) ──────────────────── */

export async function revokeToken(jti, expiresAtSeconds) {
  if (!isRedisReady() || !jti) return false;
  const ttl = Math.max(1, Number(expiresAtSeconds) - Math.floor(Date.now() / 1000));
  try {
    await getRedis().set(redisKeys.revoked(jti), '1', 'EX', ttl);
    return true;
  } catch {
    return false;
  }
}

export async function isTokenRevoked(jti) {
  if (!isRedisReady() || !jti) return false;
  try {
    return (await getRedis().exists(redisKeys.revoked(jti))) === 1;
  } catch {
    return false;
  }
}

/* ──────────────── Verrous distribués de réservation de stock ─────────────── */

const localLocks = new Set();
const LOCK_TTL_MS = 8000;

async function acquireRedisLock(key, token) {
  return getRedis().set(key, token, 'PX', LOCK_TTL_MS, 'NX');
}

const RELEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end`;

async function releaseRedisLock(key, token) {
  try {
    await getRedis().eval(RELEASE_SCRIPT, 1, key, token);
  } catch {
    /* le verrou expirera de lui-même */
  }
}

/**
 * Verrou court par article (Redis SET NX PX + libération atomique Lua).
 * La transaction SQL SERIALIZABLE + UPDLOCK reste la garantie anti-survente ;
 * le verrou Redis réduit la contention et sérialise les réservations.
 * Si Redis est indisponible, un verrou local par processus prend le relais.
 */
export async function withStockLocks(articleIds, fn) {
  const ids = [...new Set(articleIds.map(Number))].sort((a, b) => a - b);
  const token = randomUUID();
  const acquiredRedis = [];
  const acquiredLocal = [];

  try {
    for (const id of ids) {
      const key = redisKeys.stockLock(id);
      if (isRedisReady()) {
        let locked = false;
        for (let attempt = 0; attempt < 6 && !locked; attempt += 1) {
          try {
            locked = Boolean(await acquireRedisLock(key, token));
          } catch {
            locked = false;
            break;
          }
          if (!locked) await new Promise((resolve) => setTimeout(resolve, 60 + attempt * 40));
        }
        if (!locked && isRedisReady()) {
          throw new AppError(409, 'STOCK_BUSY', 'Un autre mouvement de stock est en cours, veuillez réessayer.');
        }
        if (locked) acquiredRedis.push(key);
        else {
          if (localLocks.has(id)) {
            throw new AppError(409, 'STOCK_BUSY', 'Un autre mouvement de stock est en cours, veuillez réessayer.');
          }
          localLocks.add(id);
          acquiredLocal.push(id);
        }
      } else {
        if (localLocks.has(id)) {
          throw new AppError(409, 'STOCK_BUSY', 'Un autre mouvement de stock est en cours, veuillez réessayer.');
        }
        localLocks.add(id);
        acquiredLocal.push(id);
      }
    }
    return await fn();
  } finally {
    await Promise.all(acquiredRedis.map((key) => releaseRedisLock(key, token)));
    acquiredLocal.forEach((id) => localLocks.delete(id));
  }
}

/* ───────────────── Classement distributeurs (Redis ZSET) ───────────────── */

export async function incrementLeaderboard(vdrid, amount, date = new Date()) {
  if (!isRedisReady() || !vdrid) return false;
  const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  const score = Math.max(0, Number(amount) || 0);
  try {
    const pipeline = getRedis().pipeline();
    pipeline.zincrby(redisKeys.leaderboard('all'), score, vdrid);
    pipeline.zincrby(redisKeys.leaderboard(month), score, vdrid);
    pipeline.expire(redisKeys.leaderboard(month), 60 * 60 * 24 * 400);
    await pipeline.exec();
    return true;
  } catch {
    return false;
  }
}

export async function readLeaderboard(period = 'all', limit = 10) {
  if (!isRedisReady()) return null;
  try {
    const raw = await getRedis().zrevrange(redisKeys.leaderboard(period), 0, limit - 1, 'WITHSCORES');
    const out = [];
    for (let i = 0; i < raw.length; i += 2) {
      out.push({ vdrid: raw[i], score: Number(raw[i + 1]) });
    }
    return out;
  } catch {
    return null;
  }
}
