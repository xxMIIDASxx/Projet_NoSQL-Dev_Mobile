import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/helpers.js';
import {
  getDistributeurByUserId,
  getDistributorClients,
  getDistributorOverview,
  getDistributorRoute,
  getDistributorStock,
} from '../services/distributor.service.js';
import { getDistributorCommissions } from '../services/commission.service.js';
import {
  addOrderPayment,
  claimOrderForDistributor,
  deliverOrder,
  listOrders,
} from '../services/order.service.js';

const router = Router();

const monthQuery = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Format attendu : AAAA-MM')
    .optional(),
});
const idParam = z.object({ id: z.coerce.number().int().positive() });
// CARTE (bientôt) et les anciens modes ne sont pas acceptés par l'API pour l'instant.
const modes = ['ESPECES'];
const modePaiementSchema = z.enum(modes, {
  error: 'Mode de paiement indisponible : seul le paiement en espèces est accepté pour le moment (carte bancaire : bientôt).',
});

const deliverSchema = z.object({
  lignes: z
    .array(
      z.object({
        ligneId: z.coerce.number().int().positive(),
        quantiteLivree: z.coerce.number().int().min(0).max(9999),
      }),
    )
    .min(1, 'Aucune ligne à livrer')
    .max(60),
  paiement: z
    .object({
      montant: z.coerce.number().min(0, 'Le montant ne peut pas être négatif').max(10000000),
      modePaiement: modePaiementSchema.optional(),
    })
    .optional(),
});

const paymentSchema = z.object({
  montant: z.coerce.number().positive('Le montant doit être supérieur à 0').max(10000000),
  modePaiement: modePaiementSchema.optional(),
});

router.use(
  requireAuth,
  requireRole('DISTRIBUTEUR'),
  asyncHandler(async (req, _res, next) => {
    req.distributeur = await getDistributeurByUserId(req.user.id);
    next();
  }),
);

router.get(
  '/overview',
  validate({ query: monthQuery }),
  asyncHandler(async (req, res) => {
    res.json({ data: await getDistributorOverview(req.distributeur.vdrid, req.validQuery.month) });
  }),
);

router.get(
  '/route',
  asyncHandler(async (req, res) => {
    res.json({ data: await getDistributorRoute(req.distributeur.vdrid) });
  }),
);

router.get(
  '/clients',
  asyncHandler(async (req, res) => {
    res.json({ data: await getDistributorClients(req.distributeur.vdrid) });
  }),
);

router.get(
  '/stock',
  asyncHandler(async (req, res) => {
    res.json({ data: await getDistributorStock(req.distributeur.vdrid) });
  }),
);

router.get(
  '/commissions',
  validate({ query: monthQuery }),
  asyncHandler(async (req, res) => {
    res.json({ data: await getDistributorCommissions(req.distributeur.vdrid, req.validQuery.month) });
  }),
);

router.get(
  '/history',
  validate({
    query: z.object({
      statut: z.enum(['EN_ATTENTE', 'EN_LIVRAISON', 'LIVREE', 'ANNULEE']).optional(),
      limit: z.coerce.number().int().min(1).max(200).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const orders = await listOrders({
      role: 'DISTRIBUTEUR',
      vdrid: req.distributeur.vdrid,
      statut: req.validQuery.statut,
      limit: req.validQuery.limit ?? 60,
    });
    res.json({ data: orders, meta: { total: orders.length } });
  }),
);

router.post(
  '/orders/:id/claim',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const order = await claimOrderForDistributor(req.params.id, req.distributeur.vdrid, req);
    res.json({ data: order, message: 'Commande prise en charge. Elle a été chargée sur votre stock mobile.' });
  }),
);

router.post(
  '/orders/:id/deliver',
  validate({ params: idParam, body: deliverSchema }),
  asyncHandler(async (req, res) => {
    const result = await deliverOrder(req.params.id, req.body, req);
    res.json({ data: result, message: 'Livraison validée et règlement enregistré.' });
  }),
);

router.post(
  '/orders/:id/payments',
  validate({ params: idParam, body: paymentSchema }),
  asyncHandler(async (req, res) => {
    const result = await addOrderPayment(req.params.id, req.body, req);
    res.status(201).json({ data: result, message: 'Encaissement complémentaire enregistré.' });
  }),
);

export { router as distributorRouter };
