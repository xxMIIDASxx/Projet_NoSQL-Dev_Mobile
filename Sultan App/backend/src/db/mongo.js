import { MongoClient } from 'mongodb';
import { config } from '../config.js';

let client = null;
let db = null;
let lastError = null;

export const collections = {
  fiches: 'fiches_the',
  audits: 'audit_logs',
  syncLogs: 'sync_logs',
};

export async function connectMongo() {
  if (db) return db;
  try {
    client = new MongoClient(config.mongo.uri, {
      serverSelectionTimeoutMS: config.mongo.serverSelectionTimeoutMS,
    });
    await client.connect();
    db = client.db(config.mongo.dbName);
    lastError = null;
    return db;
  } catch (error) {
    lastError = error;
    if (client) await client.close().catch(() => {});
    client = null;
    db = null;
    throw error;
  }
}

export function isMongoReady() {
  return Boolean(db);
}

export function getMongo() {
  if (!db) throw new Error('MongoDB non connecté');
  return db;
}

export function getMongoError() {
  return lastError;
}

export async function pingMongo() {
  const started = Date.now();
  try {
    if (!db) await connectMongo();
    await db.command({ ping: 1 });
    lastError = null;
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    lastError = error;
    return { ok: false, latencyMs: Date.now() - started, error: error.message };
  }
}

export async function closeMongo() {
  if (client) {
    await client.close().catch(() => {});
    client = null;
    db = null;
  }
}
