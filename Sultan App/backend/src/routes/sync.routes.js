import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/helpers.js';
import { getUserProfile } from '../services/auth.service.js';
import { getCatalog, listProductsAdmin } from '../services/catalog.service.js';
import { getDistributorCommissions } from '../services/commission.service.js';
import {
  getDistributeurByUserId,
  getDistributorClients,
  getDistributorOverview,
  getDistributorRoute,
  getDistributorStock,
} from '../services/distributor.service.js';
import { getAdminDashboard, getAdminStock, getZonesWithSecteurs, listAllUsers } from '../services/admin.service.js';
import { listOrders } from '../services/order.service.js';
import { writeSyncLog } from '../services/audit.service.js';

const router = Router();
router.use(requireAuth);

/**
 * Bootstrap de synchronisation hors-ligne : l'application télécharge un instantané
 * cohérent selon son rôle et le persiste dans AsyncStorage. Chaque appel est journalisé
 * dans MongoDB (collection sync_logs).
 */
router.get(
  '/bootstrap',
  asyncHandler(async (req, res) => {
    const role = req.user.role;
    const profile = await getUserProfile(req.user.id);
    const catalogResult = await getCatalog();
    const payload = {
      generatedAt: new Date().toISOString(),
      role,
      profile,
      catalogue: catalogResult.items,
    };
    const stats = { articles: catalogResult.items.length };

    if (role === 'CLIENT') {
      payload.commandes = await listOrders({ role: 'CLIENT', userId: req.user.id, limit: 60 });
      stats.commandes = payload.commandes.length;
    } else if (role === 'DISTRIBUTEUR') {
      const dist = await getDistributeurByUserId(req.user.id);
      const [overview, route, stock, commissions, history] = await Promise.all([
        getDistributorOverview(dist.vdrid),
        getDistributorRoute(dist.vdrid),
        getDistributorStock(dist.vdrid),
        getDistributorCommissions(dist.vdrid),
        listOrders({ role: 'DISTRIBUTEUR', vdrid: dist.vdrid, limit: 40 }),
      ]);
      payload.distributeur = dist;
      payload.overview = overview;
      payload.route = route;
      payload.stock = stock;
      payload.commissions = commissions;
      payload.historique = history;
      stats.commandes = route.commandesActives.length + route.commandesDisponibles.length;
      stats.stock = stock.totalUnites;
    } else if (role === 'ADMIN') {
      const [dashboard, products, zones, users, stock] = await Promise.all([
        getAdminDashboard(),
        listProductsAdmin(),
        getZonesWithSecteurs(),
        listAllUsers(),
        getAdminStock(),
      ]);
      payload.dashboard = dashboard;
      payload.produits = products;
      payload.zones = zones;
      payload.utilisateurs = users;
      payload.stock = stock;
      stats.commandes = dashboard.kpis.commandesTotal;
      stats.produits = products.length;
    }

    await writeSyncLog({
      userId: req.user.id,
      role,
      type: 'BOOTSTRAP',
      stats,
      req,
    });

    res.set('X-Sync-Snapshot', payload.generatedAt);
    res.json({ data: payload });
  }),
);

export { router as syncRouter };
