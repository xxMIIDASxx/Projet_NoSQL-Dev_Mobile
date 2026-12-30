import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/helpers.js';
import { addProductReview, getCatalog, getProductById } from '../services/catalog.service.js';

const router = Router();

const idParam = z.object({ id: z.coerce.number().int().positive('Identifiant produit invalide') });
const querySchema = z.object({
  search: z.string().trim().max(120).optional(),
  famille: z.string().trim().max(60).optional(),
  disponible: z.enum(['true', 'false']).optional(),
});
const reviewSchema = z.object({
  note: z.coerce.number().int().min(1).max(5),
  commentaire: z.string().trim().min(3, 'Votre avis doit contenir au moins 3 caractères').max(800),
});

router.use(requireAuth);

router.get(
  '/',
  validate({ query: querySchema }),
  asyncHandler(async (req, res) => {
    const q = req.validQuery;
    const result = await getCatalog({
      search: q.search,
      famille: q.famille,
      disponible: q.disponible === undefined ? undefined : q.disponible === 'true',
    });
    res.set('X-Cache', result.cacheHit ? 'HIT' : 'MISS');
    res.set('X-Data-Sources', 'redis,sqlserver,mongodb');
    res.json({
      data: result.items,
      meta: {
        total: result.total,
        familles: result.familles,
        cacheHit: result.cacheHit,
        source: result.cacheHit ? 'redis' : 'sqlserver+mongodb',
      },
    });
  }),
);

router.get(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    res.json({ data: await getProductById(req.params.id) });
  }),
);

router.post(
  '/:id/reviews',
  requireRole('CLIENT'),
  validate({ params: idParam, body: reviewSchema }),
  asyncHandler(async (req, res) => {
    const product = await addProductReview(req.params.id, req.body, req);
    res.status(201).json({ data: product, message: 'Merci pour votre avis vérifié.' });
  }),
);

export { router as catalogRouter };
