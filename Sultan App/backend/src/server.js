import { createApp } from './app.js';
import { assertProductionSecrets, config } from './config.js';
import { closeSql, connectSql } from './db/sql.js';
import { closeMongo, connectMongo, isMongoReady } from './db/mongo.js';
import { closeRedis, connectRedis, isRedisReady } from './db/redis.js';

async function bootstrap() {
  assertProductionSecrets();

  try {
    await connectSql();
    console.log(`[sqlserver] connecté à ${config.sql.database}`);
  } catch (error) {
    console.error('[sqlserver] connexion impossible :', error.message);
    process.exit(1);
  }

  try {
    await connectMongo();
    console.log(`[mongodb] connecté à ${config.mongo.dbName}`);
  } catch (error) {
    console.warn(`[mongodb] indisponible au démarrage (retentera à la demande) : ${error.message}`);
  }

  await connectRedis();
  console.log(`[redis] ${isRedisReady() ? 'connecté' : 'indisponible (mode dégradé, reconnexion automatique)'}`);

  const app = createApp();
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`[api] Sultan Tea API à l'écoute sur http://localhost:${config.port}/api (${config.env})`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[api] ${signal} reçu, arrêt en cours…`);
    server.close(async () => {
      await Promise.allSettled([closeSql(), closeMongo(), closeRedis()]);
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  return { app, server, mongoReady: isMongoReady(), redisReady: isRedisReady() };
}

bootstrap().catch((error) => {
  console.error('[api] erreur fatale :', error);
  process.exit(1);
});
