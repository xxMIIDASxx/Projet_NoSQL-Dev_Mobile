import { Router } from 'express';
import { z } from 'zod';
import { getRequest, sql } from '../db/sql.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/helpers.js';
import { forbidden } from '../utils/errors.js';
import { getDistributeurByUserId } from '../services/distributor.service.js';
import {
  cancelOrder,
  getOrderById,
  listOrders,
  placeClientOrder,
} from '../services/order.service.js';

const router = Router();

const idParam = z.object({ id: z.coerce.number().int().positive() });

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        articleId: z.coerce.number().int().positive(),
        quantite: z.coerce.number().int().min(1).max(99),
      }),
    )
    .min(1, 'Votre panier est vide')
    .max(30),
  adresseLivraison: z.string().trim().max(255).optional(),
  note: z.string().trim().max(500).optional(),
});

const listQuerySchema = z.object({
  statut: z.enum(['EN_ATTENTE', 'EN_LIVRAISON', 'LIVREE', 'ANNULEE']).optional(),
});

router.use(requireAuth);

router.post(
  '/',
  requireRole('CLIENT'),
  validate({ body: createOrderSchema }),
  asyncHandler(async (req, res) => {
    const order = await placeClientOrder(req.user.id, req.body, req);
    res.status(201).json({ data: order, message: 'Commande confirmée et enregistrée.' });
  }),
);

router.get(
  '/mine',
  requireRole('CLIENT'),
  validate({ query: listQuerySchema }),
  asyncHandler(async (req, res) => {
    const orders = await listOrders({
      role: 'CLIENT',
      userId: req.user.id,
      statut: req.validQuery.statut,
    });
    res.json({ data: orders, meta: { total: orders.length } });
  }),
);

router.get(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const order = await getOrderById(req.params.id);
    if (req.user.role === 'CLIENT') {
      if (order.client.userId !== req.user.id) throw forbidden('Cette commande ne vous appartient pas.');
    } else if (req.user.role === 'DISTRIBUTEUR') {
      let allowed = order.distributeurId !== null;
      if (allowed) {
        const dist = await getDistributeurByUserId(req.user.id);
        allowed = order.distributeurId === dist.vdrid;
        if (!allowed) throw forbidden('Cette commande est affectée à un autre distributeur.');
      } else {
        if (order.statut !== 'EN_ATTENTE' || !order.client.secteurId) {
          throw forbidden('Cette commande n’est pas accessible.');
        }
        const dist = await getDistributeurByUserId(req.user.id);
        const cover = await getRequest()
          .input('vdrid', sql.NVarChar(30), dist.vdrid)
          .input('sctId', sql.Int, order.client.secteurId)
          .query('SELECT COUNT(1) AS nb FROM dbo.dist_sect WHERE vdrid = @vdrid AND sct_id = @sctId');
        if ((cover.recordset[0]?.nb ?? 0) === 0) {
          throw forbidden('Cette commande n’appartient pas à l’un de vos secteurs.');
        }
      }
    }
    res.json({ data: order });
  }),
);

router.post(
  '/:id/cancel',
  requireRole('CLIENT', 'ADMIN'),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const order = await cancelOrder(req.params.id, req);
    res.json({ data: order, message: 'Commande annulée et stock restauré.' });
  }),
);

export { router as ordersRouter };
