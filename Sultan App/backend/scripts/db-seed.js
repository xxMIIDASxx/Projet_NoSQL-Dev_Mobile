/**
 * Jeu de données de démonstration Sultan Tea ; un administrateur configuré est ajouté si absent.
 * Cohérence stock : stock_entrepot final = stock cible ; les transferts et commandes sont simulés
 * chronologiquement (réservation entrepôt → chargement véhicule → livraison).
 */
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import { connectSql, closeSql, getPool, sql, withTransaction } from '../src/db/sql.js';
import { closeMongo, collections, connectMongo, getMongo } from '../src/db/mongo.js';
import { closeRedis, connectRedis } from '../src/db/redis.js';
import { getRedis, isRedisReady } from '../src/db/redis.js';
import { invalidateCatalog } from '../src/services/cache.service.js';
import { redisKeys } from '../src/config.js';
import { config } from '../src/config.js';
import { round2 } from '../src/utils/helpers.js';

const daysAgo = (days) => new Date(Date.now() - days * 86400000);
const hoursAgo = (hours) => new Date(Date.now() - hours * 3600000);

function monthDate(monthsBack, day) {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() - monthsBack;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  let safeDay = Math.min(day, lastDay);
  if (monthsBack === 0) safeDay = Math.min(safeDay, now.getUTCDate());
  return new Date(Date.UTC(year, month, safeDay, 10, 0, 0));
}

/* ─────────────────────────────── Données de référence ──────────────────── */

const ZONES = [
  { nom: 'Grand Casablanca', secteurs: [
    { libelle: 'Anfa', ville: 'Casablanca' },
    { libelle: 'Maârif', ville: 'Casablanca' },
    { libelle: 'Sidi Maârouf', ville: 'Casablanca' },
  ] },
  { nom: 'Rabat-Salé-Kénitra', secteurs: [
    { libelle: 'Agdal', ville: 'Rabat' },
    { libelle: 'Hay Riad', ville: 'Rabat' },
  ] },
  { nom: 'Marrakech-Safi', secteurs: [
    { libelle: 'Guéliz', ville: 'Marrakech' },
    { libelle: 'Hivernage', ville: 'Marrakech' },
  ] },
  { nom: 'Tanger-Tétouan-Al Hoceïma', secteurs: [
    { libelle: 'Malabata', ville: 'Tanger' },
  ] },
];

/* Catalogue officiel Sultan Tea : 48 produits extraits du fichier HTML fourni
   (catalog/sultantea-catalogue.html) et associés à leurs photos officielles. */
const CATALOG_JSON = JSON.parse(
  readFileSync(new URL('../data/catalogue-html.json', import.meta.url), 'utf8'),
);

// Stock cible après les opérations de démonstration (0 = rupture affichée dans le catalogue).
const LOW_STOCK = { TH0111: 8, TH0113: 8, TH0033: 6, BO0068: 9, TH0092: 5 };
const STOCK_CYCLE = [48, 36, 24, 12, 60, 30, 18, 42, 15, 27];
const SEED_REVIEWS = {
  TH0001: [
    { auteur: 'Salma B.', note: 5, commentaire: 'Le thé parfait pour mon rituel du matin, très parfumé sans être amer.', j: 12 },
    { auteur: 'Yassine K.', note: 4, commentaire: 'Belle boîte, sachets pratiques et un goût authentique. Je recommande.', j: 30 },
  ],
  TH0077: [
    { auteur: 'Nour E.', note: 5, commentaire: 'Un classique que mes clients redemandent chaque semaine.', j: 5 },
    { auteur: 'Imane R.', note: 5, commentaire: 'Le goût authentique du thé vert marocain, très parfumé.', j: 19 },
  ],
  TH0081: [
    { auteur: 'Karim L.', note: 4, commentaire: 'Un thé noir corsé et réconfortant, parfait au petit-déjeuner.', j: 8 },
    { auteur: 'Sofia D.', note: 5, commentaire: 'Intense et malté, se marie très bien avec une rondelle de citron.', j: 24 },
  ],
  TH0045: [
    { auteur: 'Atelier Thé & Saveurs', note: 5, commentaire: 'Un jasmin naturel, jamais synthétique. Très belle longueur en bouche.', j: 8 },
  ],
  TH0113: [
    { auteur: 'Rachid T.', note: 5, commentaire: 'Une verveine très parfumée, parfaite après le dîner.', j: 6 },
  ],
};

let inStockOrdinal = 0;
const PRODUCTS = CATALOG_JSON.products.map((product) => {
  const available = product.statut !== 'out';
  let finalStock = 0;
  if (available) {
    finalStock = LOW_STOCK[product.refThe] ?? STOCK_CYCLE[inStockOrdinal % STOCK_CYCLE.length];
    inStockOrdinal += 1;
  }
  return {
    refThe: product.refThe,
    libelle: product.libelle,
    famille: product.famille,
    origine: product.origine,
    conditionnement: product.conditionnement,
    poidsGrammes: product.poidsGrammes,
    prixUnitaire: product.prixUnitaire,
    tva: product.tva,
    imageUrl: product.imageUrl,
    finalStock,
    fiche: { ...product.fiche, avis: SEED_REVIEWS[product.refThe] || [] },
  };
});

const CLIENTS = [
  { email: 'client@sultantea.ma', nomComplet: 'Nour El Amrani', telephone: '+212 6 61 23 45 67', nomCommerce: 'Épicerie Fine Nour', adresse: '12 rue Jaber ben Hayane, Anfa, Casablanca', secteur: 'Anfa', plafondCredit: 5000 },
  { email: 'atelier@sultantea.ma', nomComplet: 'Yasmine Berrada', telephone: '+212 6 62 34 56 78', nomCommerce: 'Atelier Thé & Saveurs', adresse: '45 avenue de France, Agdal, Rabat', secteur: 'Agdal', plafondCredit: 8000 },
  { email: 'riad@sultantea.ma', nomComplet: 'Mehdi Alaoui', telephone: '+212 6 63 45 67 89', nomCommerce: 'Café Riad Guéliz', adresse: '8 rue Yougoslavie, Guéliz, Marrakech', secteur: 'Guéliz', plafondCredit: 6000 },
  { email: 'comptoir@sultantea.ma', nomComplet: 'Salma Tazi', telephone: '+212 6 64 56 78 90', nomCommerce: 'Comptoir Sidi Maârouf', adresse: 'Lot 12, zone industrielle, Sidi Maârouf, Casablanca', secteur: 'Sidi Maârouf', plafondCredit: 4000 },
];

const DISTRIBUTEURS = [
  {
    email: 'youssef@sultantea.ma', nom: 'El Amrani', prenom: 'Youssef', telephone: '+212 6 70 11 22 33',
    matriculeVehicule: 'Renault Kangoo · 4821-A-6', objectifMensuel: 45000, plafondCredit: 15000,
    secteurs: ['Anfa', 'Maârif', 'Sidi Maârouf'], commissionRate: 0.12,
  },
  {
    email: 'salma@sultantea.ma', nom: 'Bennani', prenom: 'Salma', telephone: '+212 6 71 22 33 44',
    matriculeVehicule: 'Dacia Dokker · 7712-B-1', objectifMensuel: 38000, plafondCredit: 12000,
    secteurs: ['Agdal', 'Hay Riad'], commissionRate: 0.11,
  },
  {
    email: 'karim@sultantea.ma', nom: 'Idrissi', prenom: 'Karim', telephone: '+212 6 72 33 44 55',
    matriculeVehicule: 'Peugeot Partner · 9034-C-6', objectifMensuel: 32000, plafondCredit: 10000,
    secteurs: ['Guéliz', 'Hivernage'], commissionRate: 0.10,
  },
];

const HISTORICAL_ORDERS = [
  { client: 3, dist: 0, date: monthDate(4, 12), items: { 0: 5, 10: 7, 4: 3 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 2, dist: 1, date: monthDate(3, 9), items: { 27: 4, 25: 4, 22: 2 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 3, dist: 0, date: monthDate(2, 14), items: { 0: 8, 11: 10, 23: 3 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 1, dist: 1, date: monthDate(2, 18), items: { 27: 3, 14: 4, 44: 4 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 2, dist: 2, date: monthDate(2, 7), items: { 39: 4, 46: 6, 8: 12 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 1, dist: 1, date: monthDate(1, 11), items: { 0: 5, 10: 6, 16: 6, 3: 2 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 2, dist: 2, date: monthDate(1, 16), items: { 28: 3, 25: 4, 4: 8, 6: 8 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 3, dist: 0, date: monthDate(1, 21), items: { 0: 5, 11: 5, 47: 5 }, paidRatio: 1, mode: 'ESPECES' },
];

const CURRENT_DELIVERED = [
  { client: 0, dist: 0, date: monthDate(0, 3), items: { 0: 5, 10: 6, 28: 2 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 3, dist: 0, date: monthDate(0, 6), items: { 47: 6, 14: 4, 24: 2 }, paidAmount: 200, mode: 'ESPECES' },
  { client: 0, dist: 0, date: monthDate(0, 9), items: { 22: 1, 11: 4, 25: 2 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 1, dist: 1, date: monthDate(0, 5), items: { 0: 4, 10: 5, 16: 4 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 1, dist: 1, date: monthDate(0, 10), items: { 22: 1, 28: 3 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 2, dist: 2, date: monthDate(0, 7), items: { 11: 5, 44: 5, 4: 6 }, paidAmount: 300, mode: 'ESPECES' },
  { client: 2, dist: 2, date: monthDate(0, 11), items: { 47: 1, 25: 3 }, paidRatio: 1, mode: 'ESPECES' },
  { client: 2, dist: 2, date: monthDate(0, 13), items: { 0: 4, 16: 3 }, paidRatio: 1, mode: 'ESPECES' },
];

const ACTIVE_ORDERS = [
  { client: 0, dist: 0, date: hoursAgo(18), items: { 0: 5, 10: 5, 28: 2 }, statut: 'EN_LIVRAISON' },
  { client: 1, dist: 1, date: hoursAgo(9), items: { 22: 1, 25: 4, 46: 3 }, statut: 'EN_LIVRAISON' },
];

const PENDING_ORDERS = [
  { client: 0, date: hoursAgo(3), items: { 10: 6, 46: 4, 14: 2 }, statut: 'EN_ATTENTE' },
  { client: 1, date: hoursAgo(2), items: { 0: 3, 22: 1 }, statut: 'EN_ATTENTE' },
  { client: 3, date: hoursAgo(1), items: { 14: 5, 16: 5 }, statut: 'EN_ATTENTE' },
  { client: 2, date: hoursAgo(4), items: { 10: 4, 22: 1 }, statut: 'EN_ATTENTE' },
];

/* ─────────────────────────────── Helpers SQL ───────────────────────────── */

async function q(text, inputs = [], tx = null) {
  const request = tx ? new sql.Request(tx) : new sql.Request(getPool());
  for (const [name, type, value] of inputs) request.input(name, type, value);
  return request.query(text);
}

function itemTotal(items, productIds) {
  return round2(
    Object.entries(items).reduce((sum, [idx, qty]) => {
      const product = productsByIdx[Number(idx)];
      return sum + qty * Number(product.prix_unitaire);
    }, 0),
  );
}

let productsByIdx = [];

/** Stock initial chargé sur le véhicule du distributeur d (0..2) pour le produit p. */
function initialStockFor(distIndex, productIndex) {
  if (PRODUCTS[productIndex].finalStock <= 0) return 0;
  return 5 + ((productIndex + distIndex * 2) % 6);
}

/* ─────────────────────────────── Seed SQL ──────────────────────────────── */

async function seedSql() {
  const existing = await q('SELECT COUNT(*) AS nb FROM dbo.utilisateur');
  if (existing.recordset[0].nb > 0 && !process.argv.includes('--force')) {
    console.log('[db:seed] Base déjà initialisée — étape SQL ignorée. (npm run db:reset pour repartir de zéro)');
    return false;
  }
  if (existing.recordset[0].nb > 0) {
    throw new Error('La base contient déjà des données. Utilisez "npm run db:reset" pour la recréer.');
  }

  const demoHash = await bcrypt.hash(config.seed.demoPassword, 10);
  const adminHash = await bcrypt.hash(config.seed.adminPassword, 10);
  const now = new Date();

  await withTransaction(async (tx) => {
    // 1. Zones & secteurs
    const secteurIds = new Map();
    for (const zone of ZONES) {
      const z = await q('INSERT INTO dbo.zone (nom) OUTPUT INSERTED.id VALUES (@nom)', [['nom', sql.NVarChar(100), zone.nom]], tx);
      for (const secteur of zone.secteurs) {
        const s = await q(
          'INSERT INTO dbo.secteur (libelle, ville, zone_id) OUTPUT INSERTED.sct_id, INSERTED.zone_id VALUES (@libelle, @ville, @zoneId)',
          [['libelle', sql.NVarChar(120), secteur.libelle], ['ville', sql.NVarChar(100), secteur.ville], ['zoneId', sql.Int, z.recordset[0].id]],
          tx,
        );
        secteurIds.set(secteur.libelle, { id: s.recordset[0].sct_id, zoneId: s.recordset[0].zone_id });
      }
    }

    // 2. Administrateurs
    const admin = await q(
      `INSERT INTO dbo.utilisateur (email, mot_de_passe_hash, nom_complet, telephone, role, zone_id)
       OUTPUT INSERTED.id VALUES (@email, @hash, @nom, @tel, N'ADMIN', NULL)`,
      [
        ['email', sql.NVarChar(190), config.seed.adminEmail],
        ['hash', sql.NVarChar(255), adminHash],
        ['nom', sql.NVarChar(160), 'Directeur Sultan Tea'],
        ['tel', sql.NVarChar(30), '+212 5 22 00 11 22'],
      ],
      tx,
    );
    const adminId = admin.recordset[0].id;

    await q(
      `INSERT INTO dbo.utilisateur (email, mot_de_passe_hash, nom_complet, telephone, role, zone_id)
       VALUES (@email, @hash, @nom, @tel, N'ADMIN', 1)`,
      [
        ['email', sql.NVarChar(190), 'direction@sultantea.ma'],
        ['hash', sql.NVarChar(255), demoHash],
        ['nom', sql.NVarChar(160), 'Nadia Fassi — Co-administratrice'],
        ['tel', sql.NVarChar(30), '+212 5 22 00 11 23'],
      ],
      tx,
    );

    // 3. Clients
    const clientIds = [];
    for (const client of CLIENTS) {
      const sect = secteurIds.get(client.secteur);
      const u = await q(
        `INSERT INTO dbo.utilisateur (email, mot_de_passe_hash, nom_complet, telephone, role, zone_id)
         OUTPUT INSERTED.id VALUES (@email, @hash, @nom, @tel, N'CLIENT', @zoneId)`,
        [
          ['email', sql.NVarChar(190), client.email],
          ['hash', sql.NVarChar(255), demoHash],
          ['nom', sql.NVarChar(160), client.nomComplet],
          ['tel', sql.NVarChar(30), client.telephone],
          ['zoneId', sql.Int, sect.zoneId],
        ],
        tx,
      );
      const c = await q(
        `INSERT INTO dbo.client (user_id, nom_commerce, adresse, secteur_id, plafond_credit)
         OUTPUT INSERTED.id VALUES (@userId, @nomCommerce, @adresse, @secteurId, @plafond)`,
        [
          ['userId', sql.Int, u.recordset[0].id],
          ['nomCommerce', sql.NVarChar(160), client.nomCommerce],
          ['adresse', sql.NVarChar(255), client.adresse],
          ['secteurId', sql.Int, sect.id],
          ['plafond', sql.Decimal(12, 2), client.plafondCredit],
        ],
        tx,
      );
      clientIds.push(c.recordset[0].id);
    }

    // 4. Produits (stock entrepôt = stock final + sorties prévues)
    const outflows = Array(PRODUCTS.length).fill(0);
    for (let di = 0; di < DISTRIBUTEURS.length; di += 1) {
      for (let pi = 0; pi < PRODUCTS.length; pi += 1) outflows[pi] += initialStockFor(di, pi);
    }
    const allOrders = [...HISTORICAL_ORDERS, ...CURRENT_DELIVERED, ...ACTIVE_ORDERS, ...PENDING_ORDERS];
    for (const order of allOrders) {
      for (const [idx, qty] of Object.entries(order.items)) outflows[Number(idx)] += qty;
    }

    for (const product of PRODUCTS) {
      const idx = PRODUCTS.indexOf(product);
      const result = await q(
        `INSERT INTO dbo.article_the
           (ref_the, libelle, famille, origine, conditionnement, poids_grammes, prix_unitaire, tva, stock_entrepot, image_url, actif)
         OUTPUT INSERTED.id, INSERTED.ref_the, INSERTED.libelle, INSERTED.prix_unitaire, INSERTED.tva
         VALUES (@ref, @libelle, @famille, @origine, @cond, @poids, @prix, @tva, @stock, @imageUrl, 1)`,
        [
          ['ref', sql.NVarChar(40), product.refThe],
          ['libelle', sql.NVarChar(160), product.libelle],
          ['famille', sql.NVarChar(60), product.famille],
          ['origine', sql.NVarChar(120), product.origine],
          ['cond', sql.NVarChar(100), product.conditionnement],
          ['poids', sql.Int, product.poidsGrammes],
          ['prix', sql.Decimal(12, 2), product.prixUnitaire],
          ['tva', sql.Decimal(5, 2), product.tva],
          ['stock', sql.Int, product.finalStock + outflows[idx]],
          ['imageUrl', sql.NVarChar(500), product.imageUrl],
        ],
        tx,
      );
      productsByIdx.push(result.recordset[0]);
    }

    // 5. Distributeurs + grilles de commissions
    const distributeurs = [];
    for (const d of DISTRIBUTEURS) {
      const primaryZone = secteurIds.get(d.secteurs[0]).zoneId;
      const u = await q(
        `INSERT INTO dbo.utilisateur (email, mot_de_passe_hash, nom_complet, telephone, role, zone_id)
         OUTPUT INSERTED.id VALUES (@email, @hash, @nom, @tel, N'DISTRIBUTEUR', @zoneId)`,
        [
          ['email', sql.NVarChar(190), d.email],
          ['hash', sql.NVarChar(255), demoHash],
          ['nom', sql.NVarChar(160), `${d.prenom} ${d.nom}`],
          ['tel', sql.NVarChar(30), d.telephone],
          ['zoneId', sql.Int, primaryZone],
        ],
        tx,
      );
      const userId = u.recordset[0].id;
      const vdrid = `DIST-${String(userId).padStart(4, '0')}`;
      await q(
        `INSERT INTO dbo.distributeur
           (vdrid, user_id, nom, prenom, telephone, matricule_vehicule, objectif_mensuel, plafond_credit, cree_par_admin_id)
         VALUES (@vdrid, @userId, @nom, @prenom, @tel, @vehicule, @objectif, @plafond, @adminId)`,
        [
          ['vdrid', sql.NVarChar(30), vdrid],
          ['userId', sql.Int, userId],
          ['nom', sql.NVarChar(100), d.nom],
          ['prenom', sql.NVarChar(100), d.prenom],
          ['tel', sql.NVarChar(30), d.telephone],
          ['vehicule', sql.NVarChar(60), d.matriculeVehicule],
          ['objectif', sql.Decimal(12, 2), d.objectifMensuel],
          ['plafond', sql.Decimal(12, 2), d.plafondCredit],
          ['adminId', sql.Int, adminId],
        ],
        tx,
      );
      for (let i = 0; i < d.secteurs.length; i += 1) {
        await q(
          'INSERT INTO dbo.dist_sect (vdrid, sct_id, ordre_passage) VALUES (@vdrid, @sctId, @ordre)',
          [
            ['vdrid', sql.NVarChar(30), vdrid],
            ['sctId', sql.Int, secteurIds.get(d.secteurs[i]).id],
            ['ordre', sql.Int, i + 1],
          ],
          tx,
        );
      }
      for (let i = 0; i < PRODUCTS.length; i += 1) {
        const montant = round2(Math.max(1, Math.round(PRODUCTS[i].prixUnitaire * d.commissionRate * 100) / 100));
        await q(
          'INSERT INTO dbo.commission (vdrid, article_id, montant) VALUES (@vdrid, @articleId, @montant)',
          [
            ['vdrid', sql.NVarChar(30), vdrid],
            ['articleId', sql.Int, productsByIdx[i].id],
            ['montant', sql.Decimal(12, 2), montant],
          ],
          tx,
        );
      }
      distributeurs.push({ ...d, vdrid, userId });
    }

    // 6. Transferts initiaux entrepôt → véhicules
    const transferDate = daysAgo(6);
    for (let di = 0; di < distributeurs.length; di += 1) {
      const d = distributeurs[di];
      for (let pi = 0; pi < PRODUCTS.length; pi += 1) {
        const qty = initialStockFor(di, pi);
        if (!qty) continue;
        const articleId = productsByIdx[pi].id;
        await q(
          'UPDATE dbo.article_the SET stock_entrepot = stock_entrepot - @qty WHERE id = @id',
          [['qty', sql.Int, qty], ['id', sql.Int, articleId]],
          tx,
        );
        await q(
          `UPDATE dbo.dist_stock SET quantite_embarquee = quantite_embarquee + @qty, date_maj = @date
           WHERE vdrid = @vdrid AND article_id = @articleId;
           IF @@ROWCOUNT = 0
             INSERT INTO dbo.dist_stock (vdrid, article_id, quantite_embarquee, date_maj) VALUES (@vdrid, @articleId, @qty, @date);`,
          [
            ['vdrid', sql.NVarChar(30), d.vdrid],
            ['articleId', sql.Int, articleId],
            ['qty', sql.Int, qty],
            ['date', sql.DateTime2, transferDate],
          ],
          tx,
        );
      }
    }

    const insertOrder = async (order) => {
      const client = CLIENTS[order.client];
      const dist = order.dist !== undefined ? distributeurs[order.dist] : null;
      const total = itemTotal(order.items);
      const statut = order.statut || 'LIVREE';
      const adresse = client.adresse;
      const created = order.date || now;
      const header = await q(
        `INSERT INTO dbo.commande
           (date_commande, client_id, vdrid, montant_total, statut, mode_source, adresse_livraison, note, date_livraison)
         OUTPUT INSERTED.cmd_id
         VALUES (@date, @clientId, @vdrid, @total, @statut, N'APP_CLIENT', @adresse, @note, @dateLivraison)`,
        [
          ['date', sql.DateTime2, created],
          ['clientId', sql.Int, clientIds[order.client]],
          ['vdrid', sql.NVarChar(30), statut === 'EN_ATTENTE' ? null : dist.vdrid],
          ['total', sql.Decimal(12, 2), total],
          ['statut', sql.NVarChar(20), statut],
          ['adresse', sql.NVarChar(255), adresse],
          ['note', sql.NVarChar(500), statut === 'EN_ATTENTE' ? 'Commande passée depuis l’application mobile.' : null],
          ['dateLivraison', sql.DateTime2, statut === 'LIVREE' ? new Date(created.getTime() + 3 * 3600000) : null],
        ],
        tx,
      );
      const cmdId = header.recordset[0].cmd_id;

      for (const [idx, qty] of Object.entries(order.items)) {
        const product = productsByIdx[Number(idx)];
        await q(
          `INSERT INTO dbo.ligne_commande
             (cmd_id, article_id, ref_article, libelle_article, quantite_commandee, quantite_livree, prix_unitaire_applique, tva_appliquee)
           VALUES (@cmdId, @articleId, @ref, @libelle, @qty, @livree, @prix, @tva)`,
          [
            ['cmdId', sql.Int, cmdId],
            ['articleId', sql.Int, product.id],
            ['ref', sql.NVarChar(40), product.ref_the],
            ['libelle', sql.NVarChar(160), product.libelle],
            ['qty', sql.Int, Number(qty)],
            ['livree', sql.Int, statut === 'LIVREE' ? Number(qty) : 0],
            ['prix', sql.Decimal(12, 2), Number(product.prix_unitaire)],
            ['tva', sql.Decimal(5, 2), Number(product.tva)],
          ],
          tx,
        );
        // Réservation entrepôt à la création de la commande.
        await q(
          'UPDATE dbo.article_the SET stock_entrepot = stock_entrepot - @qty WHERE id = @id',
          [['qty', sql.Int, Number(qty)], ['id', sql.Int, product.id]],
          tx,
        );
        // Chargement sur le véhicule dès que la commande est affectée.
        if (statut !== 'EN_ATTENTE') {
          await q(
            `UPDATE dbo.dist_stock SET quantite_embarquee = quantite_embarquee + @qty, date_maj = @date
             WHERE vdrid = @vdrid AND article_id = @articleId;
             IF @@ROWCOUNT = 0
               INSERT INTO dbo.dist_stock (vdrid, article_id, quantite_embarquee, date_maj) VALUES (@vdrid, @articleId, @qty, @date);`,
            [
              ['vdrid', sql.NVarChar(30), dist.vdrid],
              ['articleId', sql.Int, product.id],
              ['qty', sql.Int, Number(qty)],
              ['date', sql.DateTime2, created],
            ],
            tx,
          );
        }
        // Livraison : sortie du stock mobile.
        if (statut === 'LIVREE') {
          const upd = await q(
            `UPDATE dbo.dist_stock SET quantite_embarquee = quantite_embarquee - @qty, date_maj = @date
             WHERE vdrid = @vdrid AND article_id = @articleId AND quantite_embarquee >= @qty`,
            [
              ['qty', sql.Int, Number(qty)],
              ['date', sql.DateTime2, new Date(created.getTime() + 3 * 3600000)],
              ['vdrid', sql.NVarChar(30), dist.vdrid],
              ['articleId', sql.Int, product.id],
            ],
            tx,
          );
          if (!upd.rowsAffected?.[0]) throw new Error(`Stock mobile insuffisant pendant le seed (commande ${cmdId}, article ${product.ref_the})`);
        }
      }

      if (statut === 'LIVREE') {
        const paid = order.paidAmount !== undefined ? round2(order.paidAmount) : round2(total * (order.paidRatio ?? 1));
        const reste = round2(Math.max(0, total - paid));
        if (paid > 0) {
          await q(
            `INSERT INTO dbo.reglement (cmd_id, montant_paye, reste_a_payer, mode_paiement, date_reglement)
             VALUES (@cmdId, @montant, @reste, @mode, @date)`,
            [
              ['cmdId', sql.Int, cmdId],
              ['montant', sql.Decimal(12, 2), paid],
              ['reste', sql.Decimal(12, 2), reste],
              ['mode', sql.NVarChar(20), order.mode || 'ESPECES'],
              ['date', sql.DateTime2, new Date(created.getTime() + 3 * 3600000)],
            ],
            tx,
          );
        }
      }
      return cmdId;
    };

    for (const order of [...HISTORICAL_ORDERS, ...CURRENT_DELIVERED, ...ACTIVE_ORDERS, ...PENDING_ORDERS]) {
      await insertOrder(order);
    }

    // 7. Vérification d'intégrité : le stock entrepôt doit égaler le stock cible.
    for (let i = 0; i < PRODUCTS.length; i += 1) {
      const current = await q('SELECT stock_entrepot FROM dbo.article_the WHERE id = @id', [['id', sql.Int, productsByIdx[i].id]], tx);
      if (current.recordset[0].stock_entrepot !== PRODUCTS[i].finalStock) {
        throw new Error(`Incohérence stock entrepôt pour ${PRODUCTS[i].refThe} : ${current.recordset[0].stock_entrepot} ≠ ${PRODUCTS[i].finalStock}`);
      }
    }

    // 8. Traçabilité initiale (miroir des actions d'administration).
    await q(
      `INSERT INTO dbo.commande (client_id, montant_total, statut, date_annulation, adresse_livraison, note)
       VALUES (@clientId, 0, N'ANNULEE', @date, @adresse, @note)`,
      [
        ['clientId', sql.Int, clientIds[0]],
        ['date', sql.DateTime2, daysAgo(15)],
        ['adresse', sql.NVarChar(255), CLIENTS[0].adresse],
        ['note', sql.NVarChar(500), 'Commande de démonstration annulée (aucun mouvement de stock).'],
      ],
      tx,
    );
  });

  console.log('[db:seed] SQL Server : zones, secteurs, comptes, catalogue, stocks, commandes et règlements insérés.');
  return { adminId: (await q('SELECT id FROM dbo.utilisateur WHERE email = @email', [['email', sql.NVarChar(190), config.seed.adminEmail]])).recordset[0].id };
}

async function ensureConfiguredAdmin() {
  const existing = await q(
    'SELECT id, role FROM dbo.utilisateur WHERE email = @email',
    [['email', sql.NVarChar(190), config.seed.adminEmail]],
  );
  if (existing.recordset[0]) {
    if (existing.recordset[0].role !== 'ADMIN') {
      throw new Error(`Le compte ${config.seed.adminEmail} existe mais n’a pas le rôle ADMIN.`);
    }
    return existing.recordset[0].id;
  }

  const passwordHash = await bcrypt.hash(config.seed.adminPassword, 10);
  const created = await q(
    `INSERT INTO dbo.utilisateur (email, mot_de_passe_hash, nom_complet, role, zone_id)
     OUTPUT INSERTED.id VALUES (@email, @hash, @nom, N'ADMIN', NULL)`,
    [
      ['email', sql.NVarChar(190), config.seed.adminEmail],
      ['hash', sql.NVarChar(255), passwordHash],
      ['nom', sql.NVarChar(160), 'Administrateur Sultan Tea'],
    ],
  );
  console.log(`[db:seed] Administrateur configuré ajouté : ${config.seed.adminEmail}`);
  return created.recordset[0].id;
}

/* ─────────────────────────────── Seed MongoDB ──────────────────────────── */

async function seedMongo(adminId) {
  const db = getMongo();
  const fiches = db.collection(collections.fiches);
  const now = new Date();
  const products = await q('SELECT id, ref_the, libelle, famille, origine, prix_unitaire FROM dbo.article_the ORDER BY id');
  const byRef = new Map(products.recordset.map((p) => [p.ref_the, p]));

  for (const product of PRODUCTS) {
    const row = byRef.get(product.refThe);
    if (!row) continue;
    const fiche = product.fiche;
    const avis = (fiche.avis || []).map((a, index) => ({
      id: `seed-${product.refThe}-${index + 1}`,
      clientId: null,
      userId: null,
      auteur: a.auteur,
      note: a.note,
      commentaire: a.commentaire,
      date: daysAgo(a.j),
      source: 'SEED',
    }));
    await fiches.replaceOne(
      { articleId: row.id },
      {
        articleId: row.id,
        refThe: row.ref_the,
        nom: row.libelle,
        famille: row.famille,
        origine: row.origine ?? '',
        accroche: fiche.accroche,
        histoire: fiche.histoire,
        terroir: fiche.terroir,
        notesDegustation: fiche.notesDegustation,
        intensite: fiche.intensite,
        temperatureInfusion: fiche.temperatureInfusion,
        tempsInfusion: fiche.tempsInfusion,
        bienfaits: fiche.bienfaits,
        conseils: fiche.conseils,
        conservation: fiche.conservation,
        tags: fiche.tags,
        avis,
        createdAt: now,
        updatedAt: now,
      },
      { upsert: true },
    );
  }

  // Supprime les fiches orphelines héritées d’une base SQL réinitialisée.
  const validArticleIds = products.recordset.map((p) => p.id);
  const orphans = await fiches.deleteMany({ articleId: { $nin: validArticleIds } });

  await fiches.createIndex({ articleId: 1 }, { unique: true });
  await db.collection(collections.audits).createIndex({ timestamp: -1 });
  await db.collection(collections.audits).createIndex({ action: 1, timestamp: -1 });
  await db.collection(collections.syncLogs).createIndex({ timestamp: -1 });

  // Journal d'audit de démonstration (alimente le fil d'activité du tableau de bord admin).
  const distRows = (
    await q('SELECT vdrid, nom, prenom, matricule_vehicule FROM dbo.distributeur ORDER BY vdrid')
  ).recordset;
  const [d1, d2, d3] = distRows;
  const audits = db.collection(collections.audits);
  await audits.deleteMany({ 'details.seed': true });
  const admin = { userId: adminId, email: config.seed.adminEmail, role: 'ADMIN' };
  await audits.insertMany([
    {
      action: 'TRANSFERT_STOCK', acteur: admin, cible: { type: 'distributeur', id: d1?.vdrid },
      details: { seed: true, message: `Chargement initial du véhicule ${d1?.matricule_vehicule || ''}`.trim() },
      statut: 'SUCCESS', timestamp: daysAgo(6), ip: '127.0.0.1', method: 'POST', path: '/api/admin/stock/transfer',
    },
    {
      action: 'TRANSFERT_STOCK', acteur: admin, cible: { type: 'distributeur', id: d2?.vdrid },
      details: { seed: true, message: `Chargement initial du véhicule ${d2?.matricule_vehicule || ''}`.trim() },
      statut: 'SUCCESS', timestamp: daysAgo(6), ip: '127.0.0.1', method: 'POST', path: '/api/admin/stock/transfer',
    },
    {
      action: 'TRANSFERT_STOCK', acteur: admin, cible: { type: 'distributeur', id: d3?.vdrid },
      details: { seed: true, message: `Chargement initial du véhicule ${d3?.matricule_vehicule || ''}`.trim() },
      statut: 'SUCCESS', timestamp: daysAgo(6), ip: '127.0.0.1', method: 'POST', path: '/api/admin/stock/transfer',
    },
    {
      action: 'GRILLE_COMMISSIONS_MODIFIEE', acteur: admin, cible: { type: 'distributeur', id: d3?.vdrid },
      details: { seed: true, message: 'Grille de commissions mensuelle validée' },
      statut: 'SUCCESS', timestamp: daysAgo(5), ip: '127.0.0.1', method: 'PUT', path: `/api/admin/commissions/${d3?.vdrid}`,
    },
    {
      action: 'PRODUIT_MODIFIE', acteur: admin, cible: { type: 'article_the', id: byRef.get('TH0113')?.id ?? 1 },
      details: {
        seed: true,
        message: `Alerte stock : ${byRef.get('TH0113')?.libelle ?? 'produit'} sous le seuil de 10 unités`,
      },
      statut: 'SUCCESS', timestamp: daysAgo(2), ip: '127.0.0.1', method: 'PUT', path: `/api/admin/products/${byRef.get('TH0113')?.id ?? 1}`,
    },
    {
      action: 'DISTRIBUTEUR_CREE', acteur: admin, cible: { type: 'distributeur', id: d3?.vdrid },
      details: { seed: true, message: `Compte de ${d3?.prenom} ${d3?.nom} activé pour la zone Marrakech-Safi` },
      statut: 'SUCCESS', timestamp: daysAgo(9), ip: '127.0.0.1', method: 'POST', path: '/api/admin/distributeurs',
    },
  ]);

  await db.collection(collections.syncLogs).insertOne({
    userId: adminId, role: 'ADMIN', type: 'BOOTSTRAP', statut: 'SUCCESS',
    stats: { seed: true, articles: products.recordset.length }, appareil: 'seed', timestamp: daysAgo(1),
  });

  // Synchronisation des dénormalisations (nom, famille) pour les fiches existantes.
  for (const row of products.recordset) {
    await fiches.updateOne(
      { articleId: row.id },
      { $set: { refThe: row.ref_the, nom: row.libelle, famille: row.famille, origine: row.origine ?? '' } },
    );
  }
  console.log(
    `[db:seed] MongoDB : ${products.recordset.length} fiches thé enrichies, avis, index et journal d’audit initialisés` +
      (orphans.deletedCount ? ` (${orphans.deletedCount} fiche(s) orpheline(s) supprimée(s)).` : '.'),
  );
}

/** Alimente les classements Redis (global + mois) à partir des livraisons SQL. */
async function seedLeaderboards() {
  if (!isRedisReady()) {
    console.warn('[db:seed] Redis indisponible : classements non initialisés (repli SQL automatique).');
    return;
  }
  const rows = (
    await q(
      `SELECT c.vdrid, FORMAT(c.date_livraison, 'yyyy-MM') AS mois,
              SUM(lc.quantite_livree * lc.prix_unitaire_applique) AS ca
       FROM dbo.commande c
       JOIN dbo.ligne_commande lc ON lc.cmd_id = c.cmd_id
       WHERE c.statut = N'LIVREE' AND c.vdrid IS NOT NULL
       GROUP BY c.vdrid, FORMAT(c.date_livraison, 'yyyy-MM')`,
    )
  ).recordset;
  const redis = getRedis();
  // Repart d'un classement propre (y compris les classements mensuels d'un seed précédent).
  const leaderboardKeys = await redis.keys(`${config.redis.keyPrefix}leaderboard:*`);
  if (leaderboardKeys.length) await redis.del(...leaderboardKeys);
  for (const row of rows) {
    await redis.zincrby(redisKeys.leaderboard('all'), Number(row.ca), row.vdrid);
    await redis.zincrby(redisKeys.leaderboard(row.mois), Number(row.ca), row.vdrid);
    await redis.expire(redisKeys.leaderboard(row.mois), 60 * 60 * 24 * 400);
  }
  console.log(`[db:seed] Redis : classement global + ${new Set(rows.map((r) => r.mois)).size} mois initialisés.`);
}

/* ─────────────────────────────────── Main ──────────────────────────────── */

async function main() {
  await connectSql();
  await connectMongo();
  try {
    const result = await seedSql();
    let adminId;
    if (result) adminId = result.adminId;
    else adminId = await ensureConfiguredAdmin();
    await seedMongo(adminId);
    await connectRedis();
    await seedLeaderboards();
    await invalidateCatalog();
  } finally {
    await Promise.allSettled([closeSql(), closeMongo(), closeRedis()]);
  }

  console.log('\n─── Comptes de démonstration ───');
  console.log(`  Admin        : ${config.seed.adminEmail} (mot de passe : ${config.seed.adminPassword})`);
  console.log('  Co-admin     : direction@sultantea.ma');
  console.log(`  Autres comptes de démonstration (mot de passe : ${config.seed.demoPassword}) :`);
  console.log('  Distributeurs: youssef@sultantea.ma · salma@sultantea.ma · karim@sultantea.ma');
  console.log('  Clients      : client@sultantea.ma · atelier@sultantea.ma · riad@sultantea.ma · comptoir@sultantea.ma');
}

main().catch((error) => {
  console.error('[db:seed] Échec :', error);
  process.exit(1);
});
