import Redis from 'ioredis';
import { config } from '../config.js';

let redis = null;
let lastError = null;
let connecting = null;

function buildClientOptions() {
  const common = {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 1500,
    commandTimeout: 1200,
    retryStrategy(times) {
      // Backoff plafonné : l'API reste disponible même si Redis est momentanément indisponible.
      return Math.min(times * 500, 5000);
    },
  };

  if (config.redis.sentinels.length > 0) {
    return new Redis({
      ...common,
      sentinels: config.redis.sentinels,
      name: config.redis.masterName,
      username: config.redis.username,
      password: config.redis.password,
      sentinelPassword: config.redis.sentinelPassword,
      enableTLSForSentinelMode: false,
    });
  }

  return new Redis(config.redis.url, {
    ...common,
    username: config.redis.username,
    password: config.redis.password,
  });
}

export async function connectRedis() {
  if (redis) return redis;
  if (connecting) return connecting;

  connecting = (async () => {
    const client = buildClientOptions();
    client.on('error', (error) => {
      lastError = error;
    });
    client.on('ready', () => {
      lastError = null;
    });
    try {
      await client.connect();
      redis = client;
      return client;
    } catch (error) {
      lastError = error;
      client.disconnect();
      // On garde une instance pour que ioredis retente en arrière-plan.
      redis = client;
      return null;
    } finally {
      connecting = null;
    }
  })();

  return connecting;
}

export function getRedis() {
  return redis;
}

export function isRedisReady() {
  return redis?.status === 'ready';
}

export function getRedisError() {
  return lastError;
}

export async function pingRedis() {
  const started = Date.now();
  if (!redis) return { ok: false, latencyMs: 0, error: 'non initialisé' };
  try {
    const reply = await redis.ping();
    return { ok: reply === 'PONG', latencyMs: Date.now() - started };
  } catch (error) {
    return { ok: false, latencyMs: Date.now() - started, error: error.message };
  }
}

export async function closeRedis() {
  if (redis) {
    await redis.quit().catch(() => redis?.disconnect());
    redis = null;
  }
}
