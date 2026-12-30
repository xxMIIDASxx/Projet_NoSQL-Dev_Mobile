/**
 * Initialise la base SQL Server (schéma 12 tables, idempotent).
 *   npm run db:setup            → crée la base et les tables si absentes
 *   npm run db:setup -- --drop  → recrée la base à partir de zéro (DEV UNIQUEMENT)
 *
 * LocalDB (Windows) : SQL_TRUSTED=true + SQL_CONNECTION_STRING=...
 * Docker / SQL auth : SQL_ADMIN_USER / SQL_ADMIN_PASSWORD (ou SQL_USER / SQL_PASSWORD)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
dotenv.config({ path: process.env.ENV_FILE || path.join(root, '.env'), quiet: true });

const bool = (v) => ['1', 'true', 'yes'].includes(String(v || '').toLowerCase());
const trusted = bool(process.env.SQL_TRUSTED);
const drop = process.argv.includes('--drop');
const database = process.env.SQL_DATABASE || 'SultanTea';
const schemaPath = path.resolve(root, '..', 'database', 'sqlserver', '01_schema.sql');

let sql;
let masterConfig;
let targetConfig;

if (trusted) {
  const require = createRequire(import.meta.url);
  sql = require('mssql/msnodesqlv8');
  const baseConnectionString =
    process.env.SQL_CONNECTION_STRING ||
    `Driver={ODBC Driver 18 for SQL Server};Server=(localdb)\\MSSQLLocalDB;Database=${database};Trusted_Connection=Yes;TrustServerCertificate=Yes;`;
  const withDatabase = (name) =>
    /Database=[^;]*/i.test(baseConnectionString)
      ? baseConnectionString.replace(/Database=[^;]*/i, `Database=${name}`)
      : `${baseConnectionString.replace(/;?$/, ';')}Database=${name};`;
  masterConfig = { connectionString: withDatabase('master') };
  targetConfig = { connectionString: withDatabase(database) };
} else {
  const common = {
    server: process.env.SQL_SERVER || 'localhost',
    port: Number(process.env.SQL_PORT || 1433),
    user: process.env.SQL_ADMIN_USER || process.env.SQL_USER || 'sa',
    password: process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD || '',
    options: {
      encrypt: bool(process.env.SQL_ENCRYPT),
      trustServerCertificate: !['0', 'false'].includes(String(process.env.SQL_TRUST_SERVER_CERT || 'true').toLowerCase()),
      enableArithAbort: true,
    },
    connectionTimeout: 20000,
  };
  masterConfig = { ...common, database: 'master' };
  targetConfig = { ...common, database };
}

function splitBatches(text) {
  return text
    .split(/^\s*GO\s*;?\s*$/gim)
    .map((batch) => batch.trim())
    .filter(Boolean);
}

async function main() {
  const schema = await fs.readFile(schemaPath, 'utf8');
  const allBatches = splitBatches(schema);
  // Les lots de création/usage de base sont gérés explicitement ci-dessous.
  const ddlBatches = allBatches.filter(
    (batch) => !/^USE\s+/i.test(batch) && !/CREATE\s+DATABASE/i.test(batch),
  );

  const masterPool = await new sql.ConnectionPool(masterConfig).connect();
  try {
    if (drop) {
      console.log(`[db:setup] Suppression de la base ${database}…`);
      await masterPool.request().query(
        `IF DB_ID(N'${database}') IS NOT NULL
         BEGIN
           ALTER DATABASE [${database}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
           DROP DATABASE [${database}];
         END`,
      );
    }
    await masterPool
      .request()
      .query(`IF DB_ID(N'${database}') IS NULL CREATE DATABASE [${database}];`);
  } finally {
    await masterPool.close();
  }

  const pool = await new sql.ConnectionPool(targetConfig).connect();
  try {
    for (const batch of ddlBatches) {
      await pool.request().query(batch);
    }
  } finally {
    await pool.close();
  }
  console.log(`[db:setup] Schéma SQL Server appliqué (${ddlBatches.length} lots DDL) — base ${database}.`);
}

main().catch((error) => {
  console.error('[db:setup] Échec :', error.message || error);
  process.exit(1);
});
