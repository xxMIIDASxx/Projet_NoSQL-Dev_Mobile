import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

dotenv.config({ path: process.env.ENV_FILE || path.join(rootDir, '.env'), quiet: true });

const toBool = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const sqlTrusted = toBool(process.env.SQL_TRUSTED, false);
const defaultLocalDb =
  'Driver={ODBC Driver 18 for SQL Server};Server=(localdb)\\MSSQLLocalDB;Database=SultanTea;Trusted_Connection=Yes;TrustServerCertificate=Yes;';

const sentinelHosts = (process.env.REDIS_SENTINELS || '')
  .split(',')
  .map((entry) => entry.trim())
  .filter(Boolean)
  .map((entry) => {
    const [host, port] = entry.split(':');
    return { host, port: Number(port || 26379) };
  });

export const config = {
  rootDir,
  env: process.env.NODE_ENV || 'development',
  isTest: process.env.NODE_ENV === 'test',
  port: toInt(process.env.PORT, 4000),
  corsOrigins: (process.env.CORS_ORIGINS || '*')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  jwt: {
    secret: process.env.JWT_SECRET || 'sultan-tea-dev-secret-change-me-please-32chars',
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
  },
  sql: {
    trusted: sqlTrusted,
    connectionString: process.env.SQL_CONNECTION_STRING || defaultLocalDb,
    server: process.env.SQL_SERVER || 'localhost',
    port: toInt(process.env.SQL_PORT, 1433),
    database: process.env.SQL_DATABASE || 'SultanTea',
    user: process.env.SQL_USER || 'sultan_api',
    password: process.env.SQL_PASSWORD || '',
    encrypt: toBool(process.env.SQL_ENCRYPT, false),
    trustServerCertificate: toBool(process.env.SQL_TRUST_SERVER_CERT, true),
  },
  mongo: {
    uri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/sultan_tea',
    dbName: process.env.MONGO_DB || 'sultan_tea',
    serverSelectionTimeoutMS: toInt(process.env.MONGO_TIMEOUT_MS, 4000),
  },
  redis: {
    url: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
    username: process.env.REDIS_USER || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
    sentinels: sentinelHosts,
    masterName: process.env.REDIS_MASTER_NAME || 'sultan-master',
    sentinelPassword: process.env.REDIS_SENTINEL_PASSWORD || undefined,
    keyPrefix: 'sultan:',
    catalogTtlSeconds: toInt(process.env.CATALOG_TTL_SECONDS, 120),
  },
  seed: {
    adminEmail: process.env.SEED_ADMIN_EMAIL || 'admin@gmail.com',
    adminPassword: process.env.SEED_ADMIN_PASSWORD || 'admin123',
    demoPassword: process.env.SEED_DEMO_PASSWORD || 'Demo@1234',
  },
};

export const redisKeys = {
  catalog: () => `${config.redis.keyPrefix}catalog:v1`,
  product: (id) => `${config.redis.keyPrefix}product:v1:${id}`,
  revoked: (jti) => `${config.redis.keyPrefix}jwt:revoked:${jti}`,
  stockLock: (articleId) => `${config.redis.keyPrefix}lock:stock:${articleId}`,
  leaderboard: (period = 'all') => `${config.redis.keyPrefix}leaderboard:${period}`,
};

export function assertProductionSecrets() {
  if (config.env !== 'production') return;
  const weak = [];
  if (!process.env.JWT_SECRET || config.jwt.secret.length < 32) weak.push('JWT_SECRET');
  if (config.sql.trusted || !config.sql.password) weak.push('SQL_PASSWORD');
  if (!process.env.MONGO_URI) weak.push('MONGO_URI');
  if (!config.redis.sentinels.length && !process.env.REDIS_PASSWORD) weak.push('REDIS_PASSWORD');
  if (weak.length) {
    throw new Error(`Configuration de production incomplète ou non sécurisée : ${weak.join(', ')}`);
  }
}
