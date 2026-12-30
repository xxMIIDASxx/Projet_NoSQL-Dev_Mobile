import mssql from 'mssql';
import { createRequire } from 'node:module';
import { config } from '../config.js';

const require = createRequire(import.meta.url);

/** Live ESM binding : devient le pilote msnodesqlv8 en mode LocalDB. */
export let sql = mssql;
let pool = null;

export async function connectSql() {
  if (pool?.connected) return pool;

  let connectionConfig;
  if (config.sql.trusted) {
    try {
      sql = require('mssql/msnodesqlv8');
    } catch (error) {
      throw new Error(
        `Le pilote msnodesqlv8 est requis pour SQL_TRUSTED=true (npm install). Détail : ${error.message}`,
      );
    }
    connectionConfig = { connectionString: config.sql.connectionString };
  } else {
    sql = mssql;
    connectionConfig = {
      server: config.sql.server,
      port: config.sql.port,
      database: config.sql.database,
      user: config.sql.user,
      password: config.sql.password,
      options: {
        encrypt: config.sql.encrypt,
        trustServerCertificate: config.sql.trustServerCertificate,
        enableArithAbort: true,
        useUTC: true,
      },
      pool: { max: 15, min: 0, idleTimeoutMillis: 30000 },
      connectionTimeout: 15000,
      requestTimeout: 20000,
    };
  }

  pool = await new sql.ConnectionPool(connectionConfig).connect();
  return pool;
}

export function getPool() {
  if (!pool?.connected) throw new Error('SQL Server non connecté');
  return pool;
}

export function getRequest(transaction) {
  if (transaction) return new sql.Request(transaction);
  return new sql.Request(getPool());
}

/**
 * Exécute fn dans une transaction SQL Server (rollback automatique en cas d'erreur).
 * @template T
 * @param {(tx: import('mssql').Transaction) => Promise<T>} fn
 * @param {'READ_COMMITTED'|'SERIALIZABLE'} isolation
 * @returns {Promise<T>}
 */
export async function withTransaction(fn, isolation = 'READ_COMMITTED') {
  const transaction = new sql.Transaction(getPool());
  await transaction.begin(sql.ISOLATION_LEVEL[isolation]);
  try {
    const result = await fn(transaction);
    await transaction.commit();
    return result;
  } catch (error) {
    try {
      await transaction.rollback();
    } catch {
      /* transaction déjà terminée */
    }
    throw error;
  }
}

export async function pingSql() {
  const started = Date.now();
  const result = await getPool().request().query('SELECT 1 AS ok');
  return { ok: result.recordset?.[0]?.ok === 1, latencyMs: Date.now() - started };
}

export async function closeSql() {
  if (pool) {
    await pool.close().catch(() => {});
    pool = null;
  }
}
