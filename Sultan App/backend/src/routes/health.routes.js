import { Router } from 'express';
import { pingSql } from '../db/sql.js';
import { pingMongo } from '../db/mongo.js';
import { pingRedis } from '../db/redis.js';

const router = Router();

router.get('/live', (_req, res) => {
  res.json({ data: { status: 'ok', timestamp: new Date().toISOString() } });
});

router.get('/', async (_req, res) => {
  const [sqlServer, mongodb, redis] = await Promise.all([
    pingSql().catch((error) => ({ ok: false, latencyMs: 0, error: error.message })),
    pingMongo(),
    pingRedis(),
  ]);
  const services = {
    sqlServer: { role: 'SGBD relationnel — transactions ACID', ok: sqlServer.ok, latencyMs: sqlServer.latencyMs },
    mongodb: { role: 'Documents — fiches thé, avis, audit, sync', ok: mongodb.ok, latencyMs: mongodb.latencyMs },
    redis: { role: 'Cache, révocation JWT, verrous stock, classement', ok: redis.ok, latencyMs: redis.latencyMs },
  };
  const allOk = services.sqlServer.ok && services.mongodb.ok && services.redis.ok;
  res.status(allOk ? 200 : 503).json({
    data: {
      status: allOk ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      services,
    },
  });
});

export { router as healthRouter };
