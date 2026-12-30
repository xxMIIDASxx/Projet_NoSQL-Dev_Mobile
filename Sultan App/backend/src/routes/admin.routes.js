import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/helpers.js';
import {
  createAdmin,
  createDistributeur,
  createSecteur,
  createZone,
  getAdminDashboard,
  getAdminStock,
  getAllCommissions,
  getLeaderboardAdmin,
  getZonesWithSecteurs,
  listAllUsers,
  listReglementsAdmin,
  setUserActive,
  transferStock,
  updateDistributeur,
  updateSecteur,
  updateZone,
} from '../services/admin.service.js';
import {
  createProduct,
  deactivateProduct,
  getProductById,
  listProductsAdmin,
  updateProduct,
} from '../services/catalog.service.js';
import { getDistributorCommissions, setCommissionGrid } from '../services/commission.service.js';
import {
  assignOrderToDistributor,
  cancelOrder,
  listOrders,
} from '../services/order.service.js';
import { listAuditLogs, listSyncLogs } from '../services/audit.service.js';

const router = Router();
const FAMILLES = [
  'Thé Vert', 'Thé à la Menthe', 'Thé Noir', 'Infusions', 'Coffrets',
  'Green Tea', 'Iced Tea', 'Black Tea', 'Packs & Extras',
];
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const idParam = z.object({ id: z.coerce.number().int().positive() });
const vdridParam = z.object({ vdrid: z.string().trim().min(2).max(30) });

const ficheSchema = z.object({
  accroche: z.string().max(240).optional(),
  histoire: z.string().max(2500).optional(),
  terroir: z.string().max(300).optional(),
  notesDegustation: z.array(z.string().max(80)).max(10).optional(),
  intensite: z.coerce.number().int().min(1).max(5).nullable().optional(),
  temperatureInfusion: z.coerce.number().int().min(40).max(100).nullable().optional(),
  tempsInfusion: z.string().max(40).optional(),
  bienfaits: z.array(z.string().max(120)).max(8).optional(),
  conseils: z.array(z.string().max(240)).max(8).optional(),
  conservation: z.string().max(300).optional(),
  tags: z.array(z.string().max(40)).max(10).optional(),
});

const productSchema = z.object({
  refThe: z.string().trim().min(2).max(40),
  libelle: z.string().trim().min(2).max(160),
  famille: z.enum(FAMILLES),
  origine: z.string().trim().max(120).nullable().optional(),
  conditionnement: z.string().trim().min(2).max(100),
  poidsGrammes: z.coerce.number().int().positive().nullable().optional(),
  prixUnitaire: z.coerce.number().min(0, 'Le prix ne peut pas être négatif').max(1000000),
  tva: z.coerce.number().min(0).max(100).optional(),
  stockEntrepot: z.coerce.number().int().min(0).max(1000000).optional(),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  actif: z.boolean().optional(),
  fiche: ficheSchema.optional(),
});

const distributeurCreateSchema = z.object({
  email: z.string().trim().email().max(190),
  password: z.string().min(8, 'Minimum 8 caractères').max(72),
  nom: z.string().trim().min(2).max(100),
  prenom: z.string().trim().min(2).max(100),
  telephone: z.string().trim().max(30).optional().or(z.literal('')),
  matriculeVehicule: z.string().trim().max(60).optional().or(z.literal('')),
  objectifMensuel: z.coerce.number().min(0).max(100000000).optional(),
  plafondCredit: z.coerce.number().min(0).max(100000000).optional(),
  secteurIds: z.array(z.coerce.number().int().positive()).min(1, 'Sélectionnez au moins un secteur').max(30),
});

const distributeurUpdateSchema = z.object({
  nom: z.string().trim().min(2).max(100).optional(),
  prenom: z.string().trim().min(2).max(100).optional(),
  telephone: z.string().trim().max(30).optional().or(z.literal('')),
  matriculeVehicule: z.string().trim().max(60).optional().or(z.literal('')),
  objectifMensuel: z.coerce.number().min(0).max(100000000).optional(),
  plafondCredit: z.coerce.number().min(0).max(100000000).optional(),
  statutTournee: z.enum(['DISPONIBLE', 'EN_TOURNEE', 'INDISPONIBLE']).optional(),
  secteurIds: z.array(z.coerce.number().int().positive()).min(1).max(30).optional(),
});

const adminCreateSchema = z.object({
  email: z.string().trim().email().max(190),
  password: z.string().min(8).max(72),
  nomComplet: z.string().trim().min(2).max(160),
  telephone: z.string().trim().max(30).optional().or(z.literal('')),
  zoneId: z.coerce.number().int().positive().nullable().optional(),
});

router.use(requireAuth, requireRole('ADMIN'));

/* ─────────────────────────────── Dashboard ─────────────────────────────── */

router.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    res.json({ data: await getAdminDashboard() });
  }),
);

/* ─────────────────────────────── Utilisateurs ───────────────────────────── */

router.get(
  '/users',
  validate({
    query: z.object({
      role: z.enum(['CLIENT', 'DISTRIBUTEUR', 'ADMIN']).optional(),
      search: z.string().trim().max(100).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const users = await listAllUsers(req.validQuery);
    res.json({ data: users, meta: { total: users.length } });
  }),
);

router.post(
  '/distributeurs',
  validate({ body: distributeurCreateSchema }),
  asyncHandler(async (req, res) => {
    const profile = await createDistributeur(req.body, req);
    res.status(201).json({ data: profile, message: 'Compte distributeur créé.' });
  }),
);

router.patch(
  '/distributeurs/:vdrid',
  validate({ params: vdridParam, body: distributeurUpdateSchema }),
  asyncHandler(async (req, res) => {
    const profile = await updateDistributeur(req.params.vdrid, req.body, req);
    res.json({ data: profile, message: 'Compte distributeur mis à jour.' });
  }),
);

router.post(
  '/admins',
  validate({ body: adminCreateSchema }),
  asyncHandler(async (req, res) => {
    const profile = await createAdmin(req.body, req);
    res.status(201).json({ data: profile, message: 'Compte administrateur créé.' });
  }),
);

router.patch(
  '/users/:id/status',
  validate({ params: idParam, body: z.object({ actif: z.boolean() }) }),
  asyncHandler(async (req, res) => {
    const user = await setUserActive(req.params.id, req.body.actif, req);
    res.json({ data: user, message: user.actif ? 'Compte réactivé.' : 'Compte suspendu.' });
  }),
);

/* ─────────────────────────────── Produits ──────────────────────────────── */

router.get(
  '/products',
  asyncHandler(async (_req, res) => {
    const products = await listProductsAdmin();
    res.json({ data: products, meta: { total: products.length } });
  }),
);

router.post(
  '/products',
  validate({ body: productSchema }),
  asyncHandler(async (req, res) => {
    const product = await createProduct(req.body, req);
    res.status(201).json({ data: product, message: 'Thé ajouté au catalogue.' });
  }),
);

router.get(
  '/products/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    res.json({ data: await getProductById(req.params.id) });
  }),
);

router.put(
  '/products/:id',
  validate({ params: idParam, body: productSchema.partial() }),
  asyncHandler(async (req, res) => {
    const product = await updateProduct(req.params.id, req.body, req);
    res.json({ data: product, message: 'Fiche produit mise à jour.' });
  }),
);

router.delete(
  '/products/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const product = await deactivateProduct(req.params.id, req);
    res.json({ data: product, message: 'Produit désactivé (archivé).' });
  }),
);

/* ─────────────────────────── Zones & secteurs ───────────────────────────── */

router.get(
  '/zones',
  asyncHandler(async (_req, res) => {
    res.json({ data: await getZonesWithSecteurs() });
  }),
);

router.post(
  '/zones',
  validate({ body: z.object({ nom: z.string().trim().min(2).max(100) }) }),
  asyncHandler(async (req, res) => {
    res.status(201).json({ data: await createZone(req.body, req), message: 'Zone créée.' });
  }),
);

router.patch(
  '/zones/:id',
  validate({ params: idParam, body: z.object({ nom: z.string().trim().min(2).max(100) }) }),
  asyncHandler(async (req, res) => {
    res.json({ data: await updateZone(req.params.id, req.body, req), message: 'Zone modifiée.' });
  }),
);

router.post(
  '/secteurs',
  validate({
    body: z.object({
      libelle: z.string().trim().min(2).max(120),
      ville: z.string().trim().min(2).max(100),
      zoneId: z.coerce.number().int().positive(),
    }),
  }),
  asyncHandler(async (req, res) => {
    res.status(201).json({ data: await createSecteur(req.body, req), message: 'Secteur créé.' });
  }),
);

router.patch(
  '/secteurs/:id',
  validate({
    params: idParam,
    body: z.object({
      libelle: z.string().trim().min(2).max(120).optional(),
      ville: z.string().trim().min(2).max(100).optional(),
      zoneId: z.coerce.number().int().positive().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    res.json({ data: await updateSecteur(req.params.id, req.body, req), message: 'Secteur modifié.' });
  }),
);

/* ───────────────────────────────── Stock ───────────────────────────────── */

router.get(
  '/stock',
  asyncHandler(async (_req, res) => {
    res.json({ data: await getAdminStock() });
  }),
);

router.post(
  '/stock/transfer',
  validate({
    body: z.object({
      distributeurId: z.string().trim().min(2).max(30),
      items: z
        .array(
          z.object({
            articleId: z.coerce.number().int().positive(),
            quantite: z.coerce.number().int().min(1).max(100000),
          }),
        )
        .min(1, 'Ajoutez au moins un article')
        .max(50),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await transferStock(req.body, req);
    res.status(201).json({
      data: result,
      message: `Transfert effectué : ${result.totalUnites} unité(s) chargée(s).`,
    });
  }),
);

/* ─────────────────────────────── Commandes ─────────────────────────────── */

router.get(
  '/orders',
  validate({
    query: z.object({
      statut: z.enum(['EN_ATTENTE', 'EN_LIVRAISON', 'LIVREE', 'ANNULEE']).optional(),
      search: z.string().trim().max(100).optional(),
      limit: z.coerce.number().int().min(1).max(200).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const orders = await listOrders({
      role: 'ADMIN',
      statut: req.validQuery.statut,
      search: req.validQuery.search,
      limit: req.validQuery.limit ?? 80,
    });
    res.json({ data: orders, meta: { total: orders.length } });
  }),
);

router.patch(
  '/orders/:id/assign',
  validate({ params: idParam, body: z.object({ distributeurId: z.string().trim().min(2).max(30) }) }),
  asyncHandler(async (req, res) => {
    const order = await assignOrderToDistributor(req.params.id, req.body.distributeurId, req);
    res.json({ data: order, message: 'Commande affectée et chargée sur le stock du distributeur.' });
  }),
);

router.post(
  '/orders/:id/cancel',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const order = await cancelOrder(req.params.id, req);
    res.json({ data: order, message: 'Commande annulée et stock restauré.' });
  }),
);

/* ─────────────────────────────── Commissions ───────────────────────────── */

router.get(
  '/commissions',
  validate({
    query: z.object({
      vdrid: z.string().trim().max(30).optional(),
      month: z.string().regex(MONTH_RE, 'Format attendu : AAAA-MM').optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { vdrid, month } = req.validQuery;
    const [synthese, grille] = await Promise.all([
      getAllCommissions({ month, vdrid }),
      vdrid ? getDistributorCommissions(vdrid, month) : Promise.resolve(null),
    ]);
    res.json({ data: { synthese, grille } });
  }),
);

router.put(
  '/commissions/:vdrid',
  validate({
    params: vdridParam,
    body: z.object({
      items: z
        .array(
          z.object({
            articleId: z.coerce.number().int().positive(),
            montant: z.coerce.number().min(0, 'Montant invalide').max(100000),
          }),
        )
        .max(100),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await setCommissionGrid(req.params.vdrid, req.body.items, req);
    res.json({ data: result, message: 'Grille de commissions enregistrée.' });
  }),
);

/* ────────────────────── Règlements, audit, classement ──────────────────── */

router.get(
  '/reglements',
  validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(200).optional() }) }),
  asyncHandler(async (req, res) => {
    const data = await listReglementsAdmin(req.validQuery.limit ?? 80);
    res.json({ data, meta: { total: data.length } });
  }),
);

router.get(
  '/leaderboard',
  validate({
    query: z.object({
      period: z.union([z.literal('all'), z.string().regex(MONTH_RE)]).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    res.json({ data: await getLeaderboardAdmin(req.validQuery.period ?? 'all') });
  }),
);

router.get(
  '/audit',
  validate({
    query: z.object({
      action: z.string().trim().max(60).optional(),
      limit: z.coerce.number().int().min(1).max(200).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const logs = await listAuditLogs({ action: req.validQuery.action, limit: req.validQuery.limit ?? 50 });
    res.json({
      data: logs.map((log) => ({ ...log, id: String(log._id), _id: undefined })),
      meta: { total: logs.length, source: 'mongodb' },
    });
  }),
);

router.get(
  '/sync-logs',
  validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(200).optional() }) }),
  asyncHandler(async (req, res) => {
    const logs = await listSyncLogs({ limit: req.validQuery.limit ?? 50 });
    res.json({
      data: logs.map((log) => ({ ...log, id: String(log._id), _id: undefined })),
      meta: { total: logs.length, source: 'mongodb' },
    });
  }),
);

export { router as adminRouter };
