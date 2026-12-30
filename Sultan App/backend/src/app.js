import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { authRouter } from './routes/auth.routes.js';
import { catalogRouter } from './routes/catalog.routes.js';
import { ordersRouter } from './routes/orders.routes.js';
import { distributorRouter } from './routes/distributor.routes.js';
import { adminRouter } from './routes/admin.routes.js';
import { syncRouter } from './routes/sync.routes.js';
import { healthRouter } from './routes/health.routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.env === 'production') app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origine non autorisée par CORS'));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Client-Platform'],
      exposedHeaders: ['X-Cache', 'X-Data-Sources', 'X-Request-Id', 'X-Sync-Snapshot'],
    }),
  );
  app.use(express.json({ limit: '512kb' }));

  app.use((req, res, next) => {
    const requestId = req.headers['x-request-id'] || randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    if (config.env !== 'test') {
      const startedAt = Date.now();
      res.on('finish', () => {
        if (req.originalUrl.startsWith('/api/health')) return;
        console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - startedAt} ms)`);
      });
    }
    next();
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1500,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => config.isTest,
  });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 80,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => config.isTest,
    message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Trop de tentatives. Réessayez dans quelques minutes.' } },
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);

  app.get('/api', (_req, res) => {
    res.json({
      data: {
        name: 'Sultan Tea API',
        version: '1.0.0',
        architecture: ['React Native', 'Node.js/Express', 'SQL Server', 'MongoDB', 'Redis'],
        endpoints: [
          '/api/health',
          '/api/auth',
          '/api/products',
          '/api/orders',
          '/api/distributor',
          '/api/admin',
          '/api/sync/bootstrap',
        ],
      },
    });
  });

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/products', catalogRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/distributor', distributorRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/sync', syncRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
