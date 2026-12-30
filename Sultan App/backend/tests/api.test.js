/**
 * Tests d'intégration bout-en-bout Sultan Tea.
 * Prérequis : SQL Server (LocalDB ou Docker), MongoDB et Redis disponibles,
 * base initialisée avec `npm run db:setup && npm run db:seed`.
 *
 * Lancement : npm test   (node --test, exécution séquentielle)
 */
process.env.NODE_ENV = 'test';

const { test, before, after } = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const supertest = (await import('supertest')).default;

const { createApp } = await import('../src/app.js');
const { connectSql, closeSql } = await import('../src/db/sql.js');
const { connectMongo, closeMongo, getMongo, collections } = await import('../src/db/mongo.js');
const { connectRedis, closeRedis, getRedis, isRedisReady } = await import('../src/db/redis.js');

const PASSWORD = process.env.SEED_DEMO_PASSWORD || 'Demo@1234';
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@gmail.com';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'admin123';
const SUFFIX = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const RUN = Date.now();
const today = new Date();
const CURRENT_MONTH = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, '0')}`;

let app;
let adminToken;
let adminUser;
let clientToken;
let clientUser;
let youssefToken;
let salmaToken;
let karimToken;
const state = {};

const api = () => supertest(app);
const bearer = (req, token) => req.set('Authorization', `Bearer ${token}`);
const close = (actual, expected, epsilon = 0.011) =>
  assert.ok(Math.abs(Number(actual) - Number(expected)) <= epsilon, `attendu ≈ ${expected}, obtenu ${actual}`);

async function login(email, password = PASSWORD) {
  const res = await api().post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `connexion ${email} : ${JSON.stringify(res.body)}`);
  return res.body.data;
}

before(async () => {
  await connectSql();
  await connectMongo();
  await connectRedis();
  app = createApp();
});

after(async () => {
  // Nettoyage des comptes de test créés à la volée (les commandes liées restent en historique).
  await Promise.allSettled([closeSql(), closeMongo(), closeRedis()]);
});

/* ───────────────────────────── 1. Santé & racine ────────────────────────── */

test('Santé : SQL Server + MongoDB + Redis opérationnels', async () => {
  const health = await api().get('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.data.status, 'ok');
  for (const key of ['sqlServer', 'mongodb', 'redis']) {
    assert.equal(health.body.data.services[key].ok, true, `${key} doit être disponible`);
  }
  const live = await api().get('/api/health/live');
  assert.equal(live.status, 200);

  const root = await api().get('/api');
  assert.equal(root.body.data.name, 'Sultan Tea API');

  const unknown = await api().get('/api/inconnue');
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.error.code, 'ROUTE_NOT_FOUND');
});

/* ───────────────────────── 2. Inscription & connexion ───────────────────── */

test('Inscription : rôle CLIENT forcé, doublon refusé, validation Zod', async () => {
  const options = await api().get('/api/auth/registration-options');
  assert.equal(options.status, 200);
  assert.ok(options.body.data.zones.length >= 4);
  assert.ok(options.body.data.secteurs.length >= 8);
  state.secteurs = options.body.data.secteurs;

  const email = `test.client.${SUFFIX}@sultantea.ma`;
  const created = await api()
    .post('/api/auth/register')
    .send({
      email,
      password: 'Client@2026',
      nomComplet: 'Client Test Automatisé',
      telephone: '+212 6 00 00 00 00',
      nomCommerce: 'Épicerie Test',
      adresse: '1 rue des Tests, Anfa, Casablanca',
      secteurId: state.secteurs[0].sctId,
      role: 'ADMIN', // tentative d'escalade de privilèges : doit être ignorée
    });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.data.user.role, 'CLIENT');
  assert.ok(created.body.data.token);
  state.newClient = { email, token: created.body.data.token, user: created.body.data.user };

  const me = await bearer(api().get('/api/auth/me'), state.newClient.token);
  assert.equal(me.status, 200);
  assert.equal(me.body.data.role, 'CLIENT');
  assert.equal(me.body.data.client.nomCommerce, 'Épicerie Test');
  assert.equal(me.body.data.client.secteurLibelle, state.secteurs[0].libelle);

  const duplicate = await api()
    .post('/api/auth/register')
    .send({ email: email.toUpperCase(), password: 'Client@2026', nomComplet: 'Doublon' });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'EMAIL_EXISTANT');

  const invalid = await api().post('/api/auth/register').send({ email: 'pas-un-email', password: '123' });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');
  assert.ok(invalid.body.error.details.length >= 2);
});

test('Connexion des comptes de démonstration + mauvais mot de passe', async () => {
  const bad = await api().post('/api/auth/login').send({ email: ADMIN_EMAIL, password: 'Mauvais@123' });
  assert.equal(bad.status, 401);
  assert.equal(bad.body.error.code, 'UNAUTHENTICATED');

  const admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  assert.equal(admin.user.role, 'ADMIN');
  adminToken = admin.token;
  adminUser = admin.user;

  const client = await login('client@sultantea.ma');
  assert.equal(client.user.role, 'CLIENT');
  assert.equal(client.user.client.nomCommerce, 'Épicerie Fine Nour');
  assert.equal(client.user.client.zoneNom, 'Grand Casablanca');
  clientToken = client.token;
  clientUser = client.user;

  const youssef = await login('youssef@sultantea.ma');
  assert.equal(youssef.user.role, 'DISTRIBUTEUR');
  assert.equal(youssef.user.secteurs.length, 3);
  assert.equal(youssef.user.distributeur.nom, 'El Amrani');
  youssefToken = youssef.token;
  state.youssef = youssef.user;

  salmaToken = (await login('salma@sultantea.ma')).token;
  karimToken = (await login('karim@sultantea.ma')).token;
  state.karim = (await login('karim@sultantea.ma')).user;
  state.atelier = await login('atelier@sultantea.ma');
});

test('RBAC : JWT obligatoire et rôles étanches', async () => {
  assert.equal((await api().get('/api/products')).status, 401);
  assert.equal((await bearer(api().get('/api/products'), 'jeton.invalide.xxx')).status, 401);

  const forbiddenCases = [
    [api().get('/api/admin/dashboard'), clientToken],
    [api().get('/api/admin/users'), youssefToken],
    [api().get('/api/distributor/overview'), adminToken],
    [api().get('/api/distributor/overview'), clientToken],
    [api().post('/api/orders').send({ items: [{ articleId: 1, quantite: 1 }] }), youssefToken],
    [api().post('/api/products/1/reviews').send({ note: 5, commentaire: 'Test interdit' }), adminToken],
    [api().get('/api/orders/mine'), adminToken],
  ];
  for (const [pending, token] of forbiddenCases) {
    const res = await bearer(pending, token);
    assert.equal(res.status, 403, `${res.req.method} ${res.req.path} → ${res.status}`);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  }
});

test('Déconnexion : le JWT est révoqué dans Redis et immédiatement refusé', async () => {
  const session = await login('atelier@sultantea.ma');
  const logout = await bearer(api().post('/api/auth/logout'), session.token);
  assert.equal(logout.status, 200);
  assert.equal(logout.body.data.revoked, true);

  const after = await bearer(api().get('/api/auth/me'), session.token);
  assert.equal(after.status, 401);
  assert.equal(after.body.error.code, 'UNAUTHENTICATED');

  if (isRedisReady()) {
    const jwt = (await import('jsonwebtoken')).default;
    const { jti } = jwt.decode(session.token);
    const ttl = await getRedis().ttl(`sultan:jwt:revoked:${jti}`);
    assert.ok(ttl > 0, 'clé de révocation présente dans Redis avec TTL');
  }
});

test('Profil : mise à jour des champs autorisés', async () => {
  const updated = await bearer(api().patch('/api/auth/me'), state.newClient.token).send({
    telephone: '+212 6 11 22 33 44',
    adresse: '22 rue des Tests, Anfa, Casablanca',
    nomCommerce: 'Épicerie Test Modifiée',
    role: 'ADMIN',
  });
  assert.equal(updated.status, 200, JSON.stringify(updated.body));
  assert.equal(updated.body.data.role, 'CLIENT');
  assert.equal(updated.body.data.client.nomCommerce, 'Épicerie Test Modifiée');
  assert.equal(updated.body.data.telephone, '+212 6 11 22 33 44');
});

/* ─────────────────────── 3. Catalogue polyglotte + cache ────────────────── */

test('Catalogue : fusion SQL + MongoDB, cache Redis HIT au 2e appel', async () => {
  const first = await bearer(api().get('/api/products'), clientToken);
  assert.equal(first.status, 200);
  assert.ok(first.body.data.length >= 48, 'au moins 48 produits au catalogue');
  assert.equal(first.body.data.filter((p) => !p.disponible).length, 4, '4 produits en rupture');
  assert.ok(first.body.data.every((p) => typeof p.imageUrl === 'string' && p.imageUrl.startsWith('https://cdn.shopify.com/')));
  assert.ok(first.body.meta.familles.includes('Green Tea'));
  assert.ok(first.body.meta.familles.includes('Infusions'));
  assert.ok(first.body.meta.familles.includes('Iced Tea'));
  assert.ok(first.body.meta.familles.includes('Black Tea'));
  assert.ok(first.body.meta.familles.includes('Packs & Extras'));
  assert.ok(['HIT', 'MISS'].includes(first.headers['x-cache']));

  const second = await bearer(api().get('/api/products'), clientToken);
  assert.equal(second.status, 200);
  assert.equal(second.headers['x-cache'], 'HIT');
  assert.equal(second.body.meta.cacheHit, true);
  assert.equal(second.body.meta.source, 'redis');
  assert.equal(second.headers['x-data-sources'], 'redis,sqlserver,mongodb');

  state.gunpowder = second.body.data.find((p) => p.refThe === 'TH0001');
  state.verveine = second.body.data.find((p) => p.refThe === 'TH0113');
  state.coffret = second.body.data.find((p) => p.refThe === 'TH0111');
  assert.ok(state.gunpowder && state.verveine && state.coffret);
  assert.equal(state.coffret.stockEntrepot, 8, 'pack de test : 8 unités en stock');
  assert.equal(state.verveine.famille, 'Infusions');
  assert.equal(state.coffret.famille, 'Packs & Extras');

  const detail = await bearer(api().get(`/api/products/${state.gunpowder.id}`), clientToken);
  assert.equal(detail.status, 200);
  assert.ok(detail.body.data.fiche.histoire.length > 100);
  assert.ok(Array.isArray(detail.body.data.fiche.avis));
  assert.ok(detail.body.data.fiche.nombreAvis >= 2);
  assert.ok(detail.body.data.fiche.noteMoyenne >= 1 && detail.body.data.fiche.noteMoyenne <= 5);
  close(detail.body.data.prixTtc, detail.body.data.prixUnitaire);
  close(detail.body.data.prixHt, detail.body.data.prixUnitaire / (1 + detail.body.data.tva / 100));
});

test('Catalogue : filtres recherche, famille et disponibilité', async () => {
  const search = await bearer(api().get('/api/products?search=menthe'), clientToken);
  assert.equal(search.status, 200);
  assert.ok(search.body.data.length >= 2);
  assert.ok(
    search.body.data.every((p) =>
      /menthe/i.test(`${p.libelle} ${p.fiche?.accroche ?? ''} ${(p.fiche?.tags ?? []).join(' ')}`),
    ),
  );

  const accentless = await bearer(
    api().get(`/api/products?search=${encodeURIComponent('the vert')}`),
    clientToken,
  );
  assert.equal(accentless.status, 200);
  assert.ok(accentless.body.data.some((p) => p.refThe === 'TH0001'));

  const famille = await bearer(
    api().get(`/api/products?famille=${encodeURIComponent('Packs & Extras')}`),
    clientToken,
  );
  assert.equal(famille.status, 200);
  assert.ok(famille.body.data.length >= 2);
  assert.ok(famille.body.data.every((p) => p.famille === 'Packs & Extras'));

  const indispo = await bearer(api().get('/api/products?disponible=false'), clientToken);
  assert.equal(indispo.status, 200);
  assert.ok(indispo.body.data.every((p) => p.disponible === false));
});

test('Avis vérifié : réservé aux acheteurs, stocké dans MongoDB, note recalculée', async () => {
  const before = await bearer(api().get(`/api/products/${state.gunpowder.id}`), clientToken);
  const beforeCount = before.body.data.fiche.nombreAvis;

  // Le nouveau client n'a jamais reçu ce thé → refus.
  const refused = await bearer(api().post(`/api/products/${state.gunpowder.id}/reviews`), state.newClient.token).send({
    note: 5,
    commentaire: 'Avis non vérifié',
  });
  assert.equal(refused.status, 403);

  // Nour a reçu du Gunpowder dans une commande livrée → avis accepté.
  const created = await bearer(api().post(`/api/products/${state.gunpowder.id}/reviews`), clientToken).send({
    note: 5,
    commentaire: `Avis de test automatisé ${SUFFIX} : un thé d’une belle fraîcheur.`,
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.data.fiche.nombreAvis, beforeCount + 1);
  const last = created.body.data.fiche.avis.at(-1);
  assert.equal(last.auteur, 'Épicerie Fine Nour');
  assert.equal(last.note, 5);

  const doc = await getMongo().collection(collections.fiches).findOne({ articleId: state.gunpowder.id });
  assert.ok(doc.avis.some((a) => a.commentaire.includes(SUFFIX)), 'avis présent dans MongoDB');

  const invalid = await bearer(api().post(`/api/products/${state.gunpowder.id}/reviews`), clientToken).send({
    note: 9,
    commentaire: 'x',
  });
  assert.equal(invalid.status, 400);
});

/* ───────────────────── 4. Administration : produits ─────────────────────── */

test('Admin produits : création, fiche Mongo, invalidation cache, modification, désactivation', async () => {
  const ref = `TEST-${SUFFIX}-A`;
  state.testProductRef = ref;
  const created = await bearer(api().post('/api/admin/products'), adminToken).send({
    refThe: ref,
    libelle: 'Thé Test Entrepôt',
    famille: 'Thé Vert',
    origine: 'Maroc',
    conditionnement: 'Boîte 50 g',
    poidsGrammes: 50,
    prixUnitaire: 50,
    tva: 10,
    stockEntrepot: 2,
    fiche: {
      accroche: 'Fiche de test créée par l’API.',
      notesDegustation: ['Herbe', 'Citron'],
      intensite: 3,
      temperatureInfusion: 80,
      tempsInfusion: '2 min',
      tags: ['Test'],
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.data.refThe, ref);
  assert.equal(created.body.data.fiche.accroche, 'Fiche de test créée par l’API.');
  assert.equal(created.body.data.disponible, true);
  close(created.body.data.prixTtc, 50);
  close(created.body.data.prixTtc, 50);
  state.testProduct = created.body.data;

  const duplicate = await bearer(api().post('/api/admin/products'), adminToken).send({
    refThe: ref,
    libelle: 'Doublon',
    famille: 'Thé Vert',
    conditionnement: 'Boîte 50 g',
    prixUnitaire: 10,
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'REF_EXISTANTE');

  const badFamily = await bearer(api().post('/api/admin/products'), adminToken).send({
    refThe: `TEST-${SUFFIX}-Z`,
    libelle: 'Famille invalide',
    famille: 'Café',
    conditionnement: 'Boîte 50 g',
    prixUnitaire: 10,
  });
  assert.equal(badFamily.status, 400);

  // Le cache a été invalidé par la création → MISS puis présence du produit.
  const catalog = await bearer(api().get('/api/products'), clientToken);
  assert.equal(catalog.headers['x-cache'], 'MISS');
  assert.ok(catalog.body.data.some((p) => p.refThe === ref));
  const cached = await bearer(api().get('/api/products'), clientToken);
  assert.equal(cached.headers['x-cache'], 'HIT');

  // Modification prix + fiche.
  const updated = await bearer(api().put(`/api/admin/products/${state.testProduct.id}`), adminToken).send({
    libelle: 'Thé Test Modifié',
    prixUnitaire: 55,
    fiche: { accroche: 'Accroche mise à jour.', tags: ['Test', 'Modifié'] },
  });
  assert.equal(updated.status, 200, JSON.stringify(updated.body));
  assert.equal(updated.body.data.libelle, 'Thé Test Modifié');
  close(updated.body.data.prixUnitaire, 55);
  assert.equal(updated.body.data.fiche.accroche, 'Accroche mise à jour.');
  assert.deepEqual(updated.body.data.fiche.tags, ['Test', 'Modifié']);
  // Les champs non fournis de la fiche sont conservés (patch MongoDB).
  assert.deepEqual(updated.body.data.fiche.notesDegustation, ['Herbe', 'Citron']);

  const catalogAfterUpdate = await bearer(api().get('/api/products'), clientToken);
  assert.equal(catalogAfterUpdate.headers['x-cache'], 'MISS');
  close(catalogAfterUpdate.body.data.find((p) => p.id === state.testProduct.id).prixUnitaire, 55);

  // Désactivation : retiré du catalogue client mais visible en admin.
  const deactivated = await bearer(api().delete(`/api/admin/products/${state.testProduct.id}`), adminToken);
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.data.actif, false);

  const catalogAfterDelete = await bearer(api().get('/api/products'), clientToken);
  assert.ok(!catalogAfterDelete.body.data.some((p) => p.id === state.testProduct.id));

  const adminList = await bearer(api().get('/api/admin/products'), adminToken);
  assert.equal(adminList.status, 200);
  assert.ok(adminList.body.data.some((p) => p.id === state.testProduct.id && p.actif === false));

  // Réactivation pour la suite des tests.
  const reactivated = await bearer(api().put(`/api/admin/products/${state.testProduct.id}`), adminToken).send({
    actif: true,
  });
  assert.equal(reactivated.status, 200);
  assert.equal(reactivated.body.data.actif, true);
});

/* ──────────────────── 5. Zones, secteurs, utilisateurs ──────────────────── */

test('Admin zones & secteurs : création, modification, doublon', async () => {
  const zoneName = `Zone Test ${SUFFIX}`;
  const zone = await bearer(api().post('/api/admin/zones'), adminToken).send({ nom: zoneName });
  assert.equal(zone.status, 201, JSON.stringify(zone.body));
  state.testZone = zone.body.data;

  const duplicateZone = await bearer(api().post('/api/admin/zones'), adminToken).send({ nom: zoneName });
  assert.equal(duplicateZone.status, 409);

  const secteur = await bearer(api().post('/api/admin/secteurs'), adminToken).send({
    libelle: `Secteur Test ${SUFFIX}`,
    ville: 'Casablanca',
    zoneId: state.testZone.id,
  });
  assert.equal(secteur.status, 201, JSON.stringify(secteur.body));
  state.testSecteur = secteur.body.data;

  const duplicateSecteur = await bearer(api().post('/api/admin/secteurs'), adminToken).send({
    libelle: state.testSecteur.libelle,
    ville: 'Casablanca',
    zoneId: state.testZone.id,
  });
  assert.equal(duplicateSecteur.status, 409);

  const patched = await bearer(api().patch(`/api/admin/secteurs/${state.testSecteur.sctId}`), adminToken).send({
    ville: 'Mohammedia',
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.data.ville, 'Mohammedia');

  const renamed = await bearer(api().patch(`/api/admin/zones/${state.testZone.id}`), adminToken).send({
    nom: `${zoneName} Reno`,
  });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.data.nom, `${zoneName} Reno`);

  const zones = await bearer(api().get('/api/admin/zones'), adminToken);
  const found = zones.body.data.find((z) => z.id === state.testZone.id);
  assert.ok(found);
  assert.equal(found.secteurs.length, 1);
  assert.equal(found.secteurs[0].ville, 'Mohammedia');
});

test('Admin utilisateurs : création distributeur, connexion, suspension immédiate, réactivation', async () => {
  const distEmail = `test.dist.${SUFFIX}@sultantea.ma`;
  const created = await bearer(api().post('/api/admin/distributeurs'), adminToken).send({
    email: distEmail,
    password: 'Dist@2026',
    nom: 'Testeur',
    prenom: 'Distributeur',
    telephone: '+212 6 99 88 77 66',
    matriculeVehicule: 'Fourgon Test · 0001-T-1',
    objectifMensuel: 30000,
    plafondCredit: 9000,
    secteurIds: [state.testSecteur.sctId, state.secteurs[0].sctId],
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.data.role, 'DISTRIBUTEUR');
  assert.match(created.body.data.distributeur.vdrid, /^DIST-\d{4}$/);
  assert.equal(created.body.data.secteurs.length, 2);
  state.newDist = created.body.data;

  // Un distributeur ne peut pas être créé par un non-admin.
  const forbidden = await bearer(api().post('/api/admin/distributeurs'), youssefToken).send({});
  assert.equal(forbidden.status, 403);

  const session = await login(distEmail, 'Dist@2026');
  assert.equal(session.user.role, 'DISTRIBUTEUR');
  const overview = await bearer(api().get('/api/distributor/overview'), session.token);
  assert.equal(overview.status, 200);
  assert.equal(overview.body.data.distributeur.objectifMensuel, 30000);

  const updated = await bearer(
    api().patch(`/api/admin/distributeurs/${state.newDist.distributeur.vdrid}`),
    adminToken,
  ).send({ objectifMensuel: 42000, statutTournee: 'EN_TOURNEE', secteurIds: [state.testSecteur.sctId] });
  assert.equal(updated.status, 200, JSON.stringify(updated.body));
  assert.equal(updated.body.data.distributeur.objectifMensuel, 42000);
  assert.equal(updated.body.data.distributeur.statutTournee, 'EN_TOURNEE');
  assert.equal(updated.body.data.secteurs.length, 1);
  assert.equal(updated.body.data.secteurs[0].sctId, state.testSecteur.sctId);

  // Suspension : le jeton existant est refusé dès la requête suivante et la connexion est bloquée.
  const suspended = await bearer(
    api().patch(`/api/admin/users/${state.newDist.id}/status`),
    adminToken,
  ).send({ actif: false });
  assert.equal(suspended.status, 200);
  assert.equal(suspended.body.data.actif, false);

  const afterSuspend = await bearer(api().get('/api/distributor/overview'), session.token);
  assert.equal(afterSuspend.status, 403);
  const loginBlocked = await api().post('/api/auth/login').send({ email: distEmail, password: 'Dist@2026' });
  assert.equal(loginBlocked.status, 403);

  // Auto-suspension interdit.
  const selfSuspend = await bearer(
    api().patch(`/api/admin/users/${adminUser.id}/status`),
    adminToken,
  ).send({ actif: false });
  assert.equal(selfSuspend.status, 403);

  const reactivated = await bearer(
    api().patch(`/api/admin/users/${state.newDist.id}/status`),
    adminToken,
  ).send({ actif: true });
  assert.equal(reactivated.body.data.actif, true);
  const session2 = await login(distEmail, 'Dist@2026');
  state.newDistToken = session2.token;

  // Création d'un second administrateur.
  const adminEmail = `test.admin.${SUFFIX}@sultantea.ma`;
  const newAdmin = await bearer(api().post('/api/admin/admins'), adminToken).send({
    email: adminEmail,
    password: 'Admin@2026',
    nomComplet: 'Administrateur Test',
    zoneId: state.testZone.id,
  });
  assert.equal(newAdmin.status, 201, JSON.stringify(newAdmin.body));
  assert.equal(newAdmin.body.data.role, 'ADMIN');
  state.newAdmin = newAdmin.body.data;

  const users = await bearer(api().get('/api/admin/users?role=DISTRIBUTEUR'), adminToken);
  assert.equal(users.status, 200);
  assert.ok(users.body.data.length >= 4);
  assert.ok(users.body.data.every((u) => u.role === 'DISTRIBUTEUR'));

  const clients = await bearer(api().get('/api/admin/users?role=CLIENT&search=Nour'), adminToken);
  assert.ok(clients.body.data.some((u) => u.email === 'client@sultantea.ma'));
});

/* ─────────────────────── 6. Transfert de stock ──────────────────────────── */

test('Admin stock : transfert entrepôt → véhicule, plafond de stock respecté', async () => {
  const before = await bearer(api().get('/api/admin/stock'), adminToken);
  assert.equal(before.status, 200);
  const productBefore = before.body.data.produits.find((p) => p.id === state.testProduct.id);
  assert.ok(productBefore);
  assert.equal(productBefore.stockEntrepot, 2);
  assert.equal(productBefore.stockDistribue, 0);

  const transfer = await bearer(api().post('/api/admin/stock/transfer'), adminToken).send({
    distributeurId: state.newDist.distributeur.vdrid,
    items: [{ articleId: state.testProduct.id, quantite: 1 }],
  });
  assert.equal(transfer.status, 201, JSON.stringify(transfer.body));
  assert.equal(transfer.body.data.totalUnites, 1);
  assert.equal(transfer.body.data.references, 1);
  assert.ok(
    transfer.body.data.stockDistributeur.produits.some(
      (p) => p.articleId === state.testProduct.id && p.stockMobile === 1,
    ),
  );

  const after = await bearer(api().get('/api/admin/stock'), adminToken);
  const productAfter = after.body.data.produits.find((p) => p.id === state.testProduct.id);
  assert.equal(productAfter.stockEntrepot, 1);
  assert.equal(productAfter.stockDistribue, 1);
  assert.ok(after.body.data.stockDistributeurs.some((row) => row.vdrid === state.newDist.distributeur.vdrid));

  const distStock = await bearer(api().get('/api/distributor/stock'), state.newDistToken);
  assert.equal(distStock.status, 200);
  assert.equal(distStock.body.data.totalUnites, 1);
  close(distStock.body.data.valeurTotale, 55);

  // Demande supérieure au stock restant → refus atomique, aucun stock négatif.
  const tooMuch = await bearer(api().post('/api/admin/stock/transfer'), adminToken).send({
    distributeurId: state.newDist.distributeur.vdrid,
    items: [{ articleId: state.testProduct.id, quantite: 5 }],
  });
  assert.equal(tooMuch.status, 409);
  assert.equal(tooMuch.body.error.code, 'STOCK_ENTREPOT_INSUFFISANT');

  const unchanged = await bearer(api().get('/api/admin/stock'), adminToken);
  const productUnchanged = unchanged.body.data.produits.find((p) => p.id === state.testProduct.id);
  assert.equal(productUnchanged.stockEntrepot, 1);
  assert.equal(productUnchanged.stockDistribue, 1);
});

/* ───────────────── 7. Parcours commande client → livraison ──────────────── */

test('Commande client : réservation du stock, statut EN_ATTENTE, visibilité limitée', async () => {
  const before = await bearer(api().get(`/api/products/${state.verveine.id}`), clientToken);
  assert.equal(before.status, 200);
  state.verveineStockBefore = before.body.data.stockEntrepot;

  const created = await bearer(api().post('/api/orders'), clientToken).send({
    items: [{ articleId: state.verveine.id, quantite: 2 }],
    note: `Commande de test ${SUFFIX}`,
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const order = created.body.data;
  assert.equal(order.statut, 'EN_ATTENTE');
  assert.match(order.numero, /^CMD-\d{6}$/);
  assert.equal(order.lignes.length, 1);
  assert.equal(order.lignes[0].quantiteCommandee, 2);
  assert.equal(order.lignes[0].quantiteLivree, 0);
  close(order.montantTotal, state.verveine.prixUnitaire * 2);
  close(order.montantLivre, 0);
  assert.equal(order.statutPaiement, 'NON_APPLICABLE');
  state.orderMain = order;
  state.verveineLineId = order.lignes[0].ligneId;

  // Stock entrepôt décrémenté immédiatement (réservation) + cache invalidé.
  const after = await bearer(api().get('/api/products'), clientToken);
  assert.equal(after.headers['x-cache'], 'MISS');
  const product = after.body.data.find((p) => p.id === state.verveine.id);
  assert.equal(product.stockEntrepot, state.verveineStockBefore - 2);

  // Un autre client ne peut ni consulter la commande ni l'annuler.
  assert.equal((await bearer(api().get(`/api/orders/${order.id}`), state.atelier.token)).status, 403);
  assert.equal((await bearer(api().post(`/api/orders/${order.id}/cancel`), state.atelier.token)).status, 403);

  // « /mine » ne liste que ses propres commandes.
  const mine = await bearer(api().get('/api/orders/mine'), clientToken);
  assert.ok(mine.body.data.some((o) => o.id === order.id));
  const others = await bearer(api().get('/api/orders/mine'), state.newClient.token);
  assert.ok(!others.body.data.some((o) => o.id === order.id));
});

test('Anti-survente : stock insuffisant refusé, deux commandes concurrentes sérialisées', async () => {
  // Refus simple : 9 packs demandés pour 8 en stock.
  const over = await bearer(api().post('/api/orders'), clientToken).send({
    items: [{ articleId: state.coffret.id, quantite: 9 }],
  });
  assert.equal(over.status, 409);
  assert.equal(over.body.error.code, 'STOCK_INSUFFISANT');
  assert.equal(over.body.error.details.disponible, 8);

  // Produit dédié : stock 2, deux clients concurrents achètent 2 unités chacun.
  const conc = await bearer(api().post('/api/admin/products'), adminToken).send({
    refThe: `TEST-${SUFFIX}-C`,
    libelle: 'Thé Test Concurrence',
    famille: 'Thé Noir',
    conditionnement: 'Boîte 20 g',
    prixUnitaire: 30,
    tva: 10,
    stockEntrepot: 2,
  });
  assert.equal(conc.status, 201);
  state.concProduct = conc.body.data;
  const [first, second] = await Promise.all([
    bearer(api().post('/api/orders'), clientToken).send({ items: [{ articleId: state.concProduct.id, quantite: 2 }] }),
    bearer(api().post('/api/orders'), state.atelier.token).send({ items: [{ articleId: state.concProduct.id, quantite: 2 }] }),
  ]);
  const statuses = [first.status, second.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 409], `statuts attendus [201, 409], obtenus ${JSON.stringify(statuses)}`);
  const rejected = first.status === 409 ? first : second;
  assert.ok(['STOCK_INSUFFISANT', 'STOCK_BUSY'].includes(rejected.body.error.code));

  const winner = first.status === 201 ? first : second;
  const winnerToken = first.status === 201 ? clientToken : state.atelier.token;
  state.concWinner = winner.body.data;
  const detail = await bearer(api().get(`/api/products/${state.concProduct.id}`), adminToken);
  assert.equal(detail.body.data.stockEntrepot, 0);
  assert.equal(detail.body.data.disponible, false);

  // Nettoyage : annulation de la commande gagnante (stock restauré) puis désactivation du produit de test.
  const cancel = await bearer(api().post(`/api/orders/${state.concWinner.id}/cancel`), winnerToken);
  assert.equal(cancel.status, 200);
  assert.equal(cancel.body.data.statut, 'ANNULEE');
  const restored = await bearer(api().get(`/api/products/${state.concProduct.id}`), adminToken);
  assert.equal(restored.body.data.stockEntrepot, 2);
  const deactivate = await bearer(api().delete(`/api/admin/products/${state.concProduct.id}`), adminToken);
  assert.equal(deactivate.status, 200);
});

test('Annulation EN_ATTENTE : stock entrepôt restauré, double annulation refusée', async () => {
  const stockBefore = (await bearer(api().get(`/api/products/${state.verveine.id}`), clientToken)).body.data.stockEntrepot;
  const created = await bearer(api().post('/api/orders'), clientToken).send({
    items: [{ articleId: state.verveine.id, quantite: 1 }],
  });
  assert.equal(created.status, 201);
  const id = created.body.data.id;

  const afterOrder = (await bearer(api().get(`/api/products/${state.verveine.id}`), clientToken)).body.data.stockEntrepot;
  assert.equal(afterOrder, stockBefore - 1);

  const cancelled = await bearer(api().post(`/api/orders/${id}/cancel`), clientToken);
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
  assert.equal(cancelled.body.data.statut, 'ANNULEE');
  assert.ok(cancelled.body.data.dateAnnulation);

  const afterCancel = (await bearer(api().get(`/api/products/${state.verveine.id}`), clientToken)).body.data.stockEntrepot;
  assert.equal(afterCancel, stockBefore);

  const again = await bearer(api().post(`/api/orders/${id}/cancel`), clientToken);
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'STATUT_NON_ANNULEABLE');
});

test('Distributeur : route, prise en charge, livraison partielle payée, commission, solde', async () => {
  const overviewBefore = await bearer(api().get('/api/distributor/overview'), youssefToken);
  assert.equal(overviewBefore.status, 200);
  const kpiBefore = overviewBefore.body.data.kpis;
  assert.ok(kpiBefore.objectifMensuel > 0);
  assert.ok(kpiBefore.commandesALivrer >= 1);
  assert.ok(kpiBefore.commandesDisponibles >= 1);
  assert.ok(kpiBefore.nombreClients >= 1);
  close(kpiBefore.commissionsMensuelles, (await bearer(api().get('/api/distributor/commissions'), youssefToken)).body.data.commissionsMensuelles);

  // Grille de commissions de Youssef.
  const commissionsBefore = await bearer(api().get('/api/distributor/commissions'), youssefToken);
  const gridRow = commissionsBefore.body.data.grille.find((g) => g.articleId === state.verveine.id);
  assert.ok(gridRow && gridRow.montant > 0, 'commission unitaire définie pour la verveine');
  state.verveineCommission = gridRow.montant;
  const caBefore = commissionsBefore.body.data.chiffreAffairesMois;
  const commBefore = commissionsBefore.body.data.commissionsMensuelles;
  const livraisonsBefore = commissionsBefore.body.data.nombreLivraisons;

  // Route : la commande d'Anfa est visible par Youssef mais pas par Karim (secteurs Marrakech).
  const routeYoussef = await bearer(api().get('/api/distributor/route'), youssefToken);
  assert.equal(routeYoussef.status, 200);
  assert.ok(routeYoussef.body.data.commandesDisponibles.some((o) => o.id === state.orderMain.id));
  assert.ok(routeYoussef.body.data.secteurs.length >= 3);
  assert.ok(routeYoussef.body.data.clients.some((c) => c.nomCommerce === 'Épicerie Fine Nour'));

  const routeKarim = await bearer(api().get('/api/distributor/route'), karimToken);
  assert.ok(!routeKarim.body.data.commandesDisponibles.some((o) => o.id === state.orderMain.id));

  // Karim ne couvre pas Anfa : lecture et prise en charge interdites.
  assert.equal((await bearer(api().get(`/api/orders/${state.orderMain.id}`), karimToken)).status, 403);
  const wrongClaim = await bearer(api().post(`/api/distributor/orders/${state.orderMain.id}/claim`), karimToken);
  assert.equal(wrongClaim.status, 403);

  // Youssef prend en charge : chargement sur son stock mobile.
  const stockBefore = await bearer(api().get('/api/distributor/stock'), youssefToken);
  const mobileBefore = stockBefore.body.data.produits.find((p) => p.articleId === state.verveine.id).stockMobile;
  const claimed = await bearer(api().post(`/api/distributor/orders/${state.orderMain.id}/claim`), youssefToken);
  assert.equal(claimed.status, 200, JSON.stringify(claimed.body));
  assert.equal(claimed.body.data.statut, 'EN_LIVRAISON');
  assert.equal(claimed.body.data.distributeurId, state.youssef.distributeur.vdrid);

  const stockAfterClaim = await bearer(api().get('/api/distributor/stock'), youssefToken);
  const mobileAfterClaim = stockAfterClaim.body.data.produits.find((p) => p.articleId === state.verveine.id).stockMobile;
  assert.equal(mobileAfterClaim, mobileBefore + 2);

  // Double prise en charge refusée.
  const reclaim = await bearer(api().post(`/api/distributor/orders/${state.orderMain.id}/claim`), youssefToken);
  assert.equal(reclaim.status, 409);

  // Un autre distributeur ne peut pas livrer cette commande.
  const wrongDeliver = await bearer(api().post(`/api/distributor/orders/${state.orderMain.id}/deliver`), karimToken).send({
    lignes: [{ ligneId: state.verveineLineId, quantiteLivree: 2 }],
    paiement: { montant: 100, modePaiement: 'ESPECES' },
  });
  assert.equal(wrongDeliver.status, 403);

  // Quantité livrée invalide → 400.
  const badQty = await bearer(api().post(`/api/distributor/orders/${state.orderMain.id}/deliver`), youssefToken).send({
    lignes: [{ ligneId: state.verveineLineId, quantiteLivree: 5 }],
    paiement: { montant: 0 },
  });
  assert.equal(badQty.status, 400);

  // Montant encaissé supérieur au montant livré → 400.
  const expectedTotal = state.verveine.prixUnitaire * 2;
  const badPayment = await bearer(api().post(`/api/distributor/orders/${state.orderMain.id}/deliver`), youssefToken).send({
    lignes: [{ ligneId: state.verveineLineId, quantiteLivree: 2 }],
    paiement: { montant: expectedTotal + 50, modePaiement: 'ESPECES' },
  });
  assert.equal(badPayment.status, 400);

  // Livraison totale avec paiement partiel de 50 DH.
  const delivered = await bearer(api().post(`/api/distributor/orders/${state.orderMain.id}/deliver`), youssefToken).send({
    lignes: [{ ligneId: state.verveineLineId, quantiteLivree: 2 }],
    paiement: { montant: 50, modePaiement: 'ESPECES' },
  });
  assert.equal(delivered.status, 200, JSON.stringify(delivered.body));
  const d = delivered.body.data;
  assert.equal(d.order.statut, 'LIVREE');
  assert.equal(d.order.statutPaiement, 'PARTIEL');
  close(d.montantLivre, expectedTotal);
  close(d.montantPaye, 50);
  close(d.resteAPayer, expectedTotal - 50);
  close(d.commissionAcquise, 2 * state.verveineCommission);
  assert.equal(d.order.lignes[0].quantiteLivree, 2);
  assert.equal(d.order.reglements.length, 1);
  assert.equal(d.order.reglements[0].modePaiement, 'ESPECES');
  assert.ok(d.order.dateLivraison);

  // Stock mobile décrémenté après livraison.
  const stockAfterDeliver = await bearer(api().get('/api/distributor/stock'), youssefToken);
  const mobileAfterDeliver = stockAfterDeliver.body.data.produits.find((p) => p.articleId === state.verveine.id).stockMobile;
  assert.equal(mobileAfterDeliver, mobileBefore);

  // Commission et chiffre d'affaires du mois mis à jour.
  const commissionsAfter = await bearer(api().get('/api/distributor/commissions'), youssefToken);
  const c = commissionsAfter.body.data;
  close(c.chiffreAffairesMois, caBefore + expectedTotal);
  close(c.commissionsMensuelles, commBefore + 2 * state.verveineCommission);
  assert.equal(c.nombreLivraisons, livraisonsBefore + 1);
  assert.ok(c.progression > 0);
  const detailLine = c.detail.find((line) => line.articleId === state.verveine.id);
  assert.ok(detailLine && detailLine.quantiteLivree >= 2);

  // Encaissement du solde : la carte (bientôt) est refusée, seules les espèces sont acceptées.
  const remaining = expectedTotal - 50;
  const cardRefused = await bearer(api().post(`/api/distributor/orders/${state.orderMain.id}/payments`), youssefToken).send({
    montant: remaining,
    modePaiement: 'CARTE',
  });
  assert.equal(cardRefused.status, 400);
  const paid = await bearer(api().post(`/api/distributor/orders/${state.orderMain.id}/payments`), youssefToken).send({
    montant: remaining,
    modePaiement: 'ESPECES',
  });
  assert.equal(paid.status, 201, JSON.stringify(paid.body));
  assert.equal(paid.body.data.order.statutPaiement, 'PAYE');
  assert.equal(paid.body.data.order.estPayee, true);
  assert.equal(paid.body.data.order.reglements.length, 2);
  assert.ok(paid.body.data.order.reglements.every((r) => r.modePaiement === 'ESPECES'));
  close(paid.body.data.order.totalPaye, expectedTotal);
  close(paid.body.data.resteAPayer, 0);

  // Nouvel encaissement refusé.
  const extra = await bearer(api().post(`/api/distributor/orders/${state.orderMain.id}/payments`), youssefToken).send({
    montant: 1,
    modePaiement: 'ESPECES',
  });
  assert.equal(extra.status, 409);
  assert.equal(extra.body.error.code, 'COMMANDE_DEJA_SOLDEE');

  // Tableau de bord : KPI recalculés + classement Redis.
  const overviewAfter = await bearer(api().get('/api/distributor/overview'), youssefToken);
  const kpiAfter = overviewAfter.body.data.kpis;
  close(kpiAfter.chiffreAffairesMois, kpiBefore.chiffreAffairesMois + expectedTotal);
  close(kpiAfter.commissionsMensuelles, kpiBefore.commissionsMensuelles + 2 * state.verveineCommission);
  assert.equal(kpiAfter.nombreLivraisons, kpiBefore.nombreLivraisons + 1);
  assert.ok(kpiAfter.rang >= 1 && kpiAfter.rang <= kpiAfter.nombreDistributeurs);
  assert.ok(overviewAfter.body.data.dernieresLivraisons.some((o) => o.id === state.orderMain.id));
});

test('Annulation EN_LIVRAISON : déchargement du véhicule et restauration entrepôt', async () => {
  const stockBefore = (await bearer(api().get(`/api/products/${state.verveine.id}`), clientToken)).body.data.stockEntrepot;
  const distStockBefore = (await bearer(api().get('/api/distributor/stock'), youssefToken)).body.data.produits.find(
    (p) => p.articleId === state.verveine.id,
  ).stockMobile;

  const created = await bearer(api().post('/api/orders'), clientToken).send({
    items: [{ articleId: state.verveine.id, quantite: 1 }],
  });
  assert.equal(created.status, 201);
  const id = created.body.data.id;
  const claimed = await bearer(api().post(`/api/distributor/orders/${id}/claim`), youssefToken);
  assert.equal(claimed.status, 200);

  const distStockLoaded = (await bearer(api().get('/api/distributor/stock'), youssefToken)).body.data.produits.find(
    (p) => p.articleId === state.verveine.id,
  ).stockMobile;
  assert.equal(distStockLoaded, distStockBefore + 1);

  // Le distributeur ne peut pas annuler ; le client ou l'admin peut.
  assert.equal((await bearer(api().post(`/api/orders/${id}/cancel`), youssefToken)).status, 403);
  const cancelled = await bearer(api().post(`/api/orders/${id}/cancel`), clientToken);
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
  assert.equal(cancelled.body.data.statut, 'ANNULEE');

  const distStockAfter = (await bearer(api().get('/api/distributor/stock'), youssefToken)).body.data.produits.find(
    (p) => p.articleId === state.verveine.id,
  ).stockMobile;
  const stockAfter = (await bearer(api().get(`/api/products/${state.verveine.id}`), clientToken)).body.data.stockEntrepot;
  assert.equal(distStockAfter, distStockBefore);
  assert.equal(stockAfter, stockBefore);
});

test('Admin : affectation d’une commande à un distributeur, livraison sans encaissement', async () => {
  const created = await bearer(api().post('/api/orders'), clientToken).send({
    items: [{ articleId: state.verveine.id, quantite: 1 }],
    note: `Commande affectée ${SUFFIX}`,
  });
  assert.equal(created.status, 201);
  const id = created.body.data.id;

  const assigned = await bearer(api().patch(`/api/admin/orders/${id}/assign`), adminToken).send({
    distributeurId: state.karim.distributeur.vdrid,
  });
  assert.equal(assigned.status, 200, JSON.stringify(assigned.body));
  assert.equal(assigned.body.data.statut, 'EN_LIVRAISON');
  assert.equal(assigned.body.data.distributeurId, state.karim.distributeur.vdrid);

  // Déjà prise → 409.
  const twice = await bearer(api().patch(`/api/admin/orders/${id}/assign`), adminToken).send({
    distributeurId: state.karim.distributeur.vdrid,
  });
  assert.equal(twice.status, 409);

  // Karim livre sans encaisser : statut IMPAYE, aucun règlement, commission due.
  const ligne = assigned.body.data.lignes[0];
  const delivered = await bearer(api().post(`/api/distributor/orders/${id}/deliver`), karimToken).send({
    lignes: [{ ligneId: ligne.ligneId, quantiteLivree: 1 }],
    paiement: { montant: 0 },
  });
  assert.equal(delivered.status, 200, JSON.stringify(delivered.body));
  assert.equal(delivered.body.data.order.statut, 'LIVREE');
  assert.equal(delivered.body.data.order.statutPaiement, 'IMPAYE');
  assert.equal(delivered.body.data.order.reglements.length, 0);
  assert.equal(delivered.body.data.commissionAcquise > 0, true);
  close(delivered.body.data.resteAPayer, state.verveine.prixUnitaire);

  // Le distributeur peut ensuite encaisser tout ou partie en espèces uniquement.
  const chequeRefused = await bearer(api().post(`/api/distributor/orders/${id}/payments`), karimToken).send({
    montant: 20,
    modePaiement: 'CHEQUE',
  });
  assert.equal(chequeRefused.status, 400);
  const cardRefused = await bearer(api().post(`/api/distributor/orders/${id}/payments`), karimToken).send({
    montant: 20,
    modePaiement: 'CARTE',
  });
  assert.equal(cardRefused.status, 400);
  const payments = await bearer(api().post(`/api/distributor/orders/${id}/payments`), karimToken).send({
    montant: 20,
    modePaiement: 'ESPECES',
  });
  assert.equal(payments.status, 201, JSON.stringify(payments.body));
  assert.equal(payments.body.data.order.statutPaiement, 'PARTIEL');
  assert.equal(payments.body.data.order.reglements.at(-1).modePaiement, 'ESPECES');
  close(payments.body.data.resteAPayer, state.verveine.prixUnitaire - 20);

  // Un montant supérieur au solde restant est refusé.
  const tooHigh = await bearer(api().post(`/api/distributor/orders/${id}/payments`), karimToken).send({
    montant: 500,
    modePaiement: 'ESPECES',
  });
  assert.equal(tooHigh.status, 400);
});

/* ───────────────────────── 8. Commissions (admin) ───────────────────────── */

test('Admin commissions : synthèse, grille personnalisée, classement Redis/SQL', async () => {
  const synthese = await bearer(api().get('/api/admin/commissions'), adminToken);
  assert.equal(synthese.status, 200);
  assert.ok(Array.isArray(synthese.body.data.synthese));
  assert.ok(synthese.body.data.synthese.some((row) => row.vdrid === state.youssef.distributeur.vdrid && row.commission > 0));
  assert.equal(synthese.body.data.grille, null);

  // Grille du nouveau distributeur de test.
  const vdrid = state.newDist.distributeur.vdrid;
  const saved = await bearer(api().put(`/api/admin/commissions/${vdrid}`), adminToken).send({
    items: [
      { articleId: state.verveine.id, montant: 12.5 },
      { articleId: state.gunpowder.id, montant: 6 },
      { articleId: state.coffret.id, montant: 0 },
    ],
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.data.grille.filter((g) => g.montant > 0).length, 2);
  const gridVerveine = saved.body.data.grille.find((g) => g.articleId === state.verveine.id);
  close(gridVerveine.montant, 12.5);

  const unknownArticle = await bearer(api().put(`/api/admin/commissions/${vdrid}`), adminToken).send({
    items: [{ articleId: 999999, montant: 5 }],
  });
  assert.equal(unknownArticle.status, 400);

  // Classement : alimenté par Redis (ZSET) avec repli SQL.
  const board = await bearer(api().get(`/api/admin/leaderboard?period=${CURRENT_MONTH}`), adminToken);
  assert.equal(board.status, 200);
  assert.ok(['redis', 'sql'].includes(board.body.data.source));
  assert.ok(board.body.data.classement.length >= 3);
  const ranked = board.body.data.classement.find((row) => row.vdrid === state.youssef.distributeur.vdrid);
  assert.ok(ranked && ranked.chiffreAffaires >= 2 * state.verveine.prixUnitaire);
  assert.ok(ranked.nom && ranked.prenom);

  const boardAll = await bearer(api().get('/api/admin/leaderboard?period=all'), adminToken);
  assert.equal(boardAll.status, 200);
  assert.equal(boardAll.body.data.classement[0].rang, 1);
});

/* ─────────────────────── 9. Tableau de bord & audit ─────────────────────── */

test('Admin dashboard, commandes, règlements, audit MongoDB, synchronisation mobile', async () => {
  const dash = await bearer(api().get('/api/admin/dashboard'), adminToken);
  assert.equal(dash.status, 200, JSON.stringify(dash.body));
  const data = dash.body.data;
  assert.equal(data.evolutionMensuelle.length, 6);
  assert.ok(data.kpis.caTotal > 0);
  assert.ok(data.kpis.commandesTotal >= 20);
  assert.ok(data.kpis.clients >= 4);
  assert.ok(data.kpis.distributeurs >= 3);
  assert.ok(data.kpis.commissionsTotal > 0);
  assert.ok(Array.isArray(data.ventesParFamille) && data.ventesParFamille.length >= 1);
  assert.ok(Array.isArray(data.ventesParSecteur) && data.ventesParSecteur.length >= 1);
  assert.ok(data.recentes.length >= 1);
  assert.equal(data.auditsRecents.length, 7);

  const orders = await bearer(api().get('/api/admin/orders?statut=LIVREE&limit=100'), adminToken);
  assert.equal(orders.status, 200);
  assert.ok(orders.body.data.length >= 10);
  assert.ok(orders.body.data.every((o) => o.statut === 'LIVREE'));

  const reglements = await bearer(api().get('/api/admin/reglements?limit=100'), adminToken);
  assert.equal(reglements.status, 200);
  const orderReglements = reglements.body.data.filter((r) => r.cmdId === state.orderMain.id);
  assert.equal(orderReglements.length, 2);
  assert.ok(orderReglements.every((r) => r.modePaiement === 'ESPECES'));
  assert.ok(reglements.body.data.every((r) => ['ESPECES', 'CARTE'].includes(r.modePaiement)));

  const audit = await bearer(api().get('/api/admin/audit?action=COMMANDE_LIVREE&limit=10'), adminToken);
  assert.equal(audit.status, 200);
  assert.equal(audit.body.meta.source, 'mongodb');
  assert.ok(audit.body.data.some((entry) => entry.cible?.id === state.orderMain.id));
  assert.ok(audit.body.data.every((entry) => entry.action === 'COMMANDE_LIVREE'));

  const trace = await bearer(api().get('/api/admin/audit?action=REGLEMENT_AJOUTE&limit=5'), adminToken);
  assert.ok(trace.body.data.some((entry) => entry.cible?.id === state.orderMain.id));

  // Bootstrap hors-ligne : un instantané par rôle, journalisé dans MongoDB.
  const clientSync = await bearer(api().get('/api/sync/bootstrap').set('X-Client-Platform', 'test-suite'), clientToken);
  assert.equal(clientSync.status, 200);
  assert.equal(clientSync.body.data.role, 'CLIENT');
  assert.ok(clientSync.body.data.catalogue.length >= 48);
  assert.ok(clientSync.body.data.commandes.some((o) => o.id === state.orderMain.id));
  assert.ok(clientSync.headers['x-sync-snapshot']);

  const distSync = await bearer(api().get('/api/sync/bootstrap'), youssefToken);
  assert.equal(distSync.status, 200);
  assert.equal(distSync.body.data.role, 'DISTRIBUTEUR');
  assert.ok(distSync.body.data.route.commandesActives);
  assert.ok(distSync.body.data.stock.totalUnites > 0);
  assert.ok(distSync.body.data.commissions.grille.length >= 48);
  assert.ok(distSync.body.data.overview.kpis);
  assert.ok(Array.isArray(distSync.body.data.historique));

  const adminSync = await bearer(api().get('/api/sync/bootstrap'), adminToken);
  assert.equal(adminSync.status, 200);
  assert.equal(adminSync.body.data.role, 'ADMIN');
  assert.ok(adminSync.body.data.dashboard.kpis);
  assert.ok(adminSync.body.data.produits.length >= 48);
  assert.ok(adminSync.body.data.zones.length >= 4);
  assert.ok(adminSync.body.data.utilisateurs.length >= 9);
  assert.ok(adminSync.body.data.stock.totaux);

  const syncLogs = await bearer(api().get('/api/admin/sync-logs?limit=5'), adminToken);
  assert.equal(syncLogs.status, 200);
  assert.ok(syncLogs.body.data.length >= 3);
  assert.ok(syncLogs.body.data.some((log) => log.role === 'CLIENT' && log.appareil === 'test-suite'));
  assert.ok(syncLogs.body.data.every((log) => log.type === 'BOOTSTRAP'));
});

/* ───────────────────── 10. Robustesse & intégrité SQL ───────────────────── */

test('Intégrité : contraintes SQL respectées (stock, statuts, unicité)', async () => {
  const { getRequest } = await import('../src/db/sql.js');
  const counts = await getRequest().query(
    `SELECT
       (SELECT COUNT(*) FROM dbo.zone) AS zones,
       (SELECT COUNT(*) FROM dbo.secteur) AS secteurs,
       (SELECT COUNT(*) FROM dbo.utilisateur) AS utilisateurs,
       (SELECT COUNT(*) FROM dbo.distributeur) AS distributeurs,
       (SELECT COUNT(*) FROM dbo.article_the) AS articles,
       (SELECT COUNT(*) FROM dbo.commande) AS commandes,
       (SELECT COUNT(*) FROM dbo.ligne_commande) AS lignes,
       (SELECT COUNT(*) FROM dbo.reglement) AS reglements,
       (SELECT COUNT(*) FROM dbo.commission) AS commissions`,
  );
  const row = counts.recordset[0];
  assert.ok(row.zones >= 5 && row.secteurs >= 9);
  assert.ok(row.utilisateurs >= 10);
  assert.ok(row.distributeurs >= 4);
  assert.ok(row.articles >= 11);
  assert.ok(row.commandes >= 24);
  assert.ok(row.lignes >= 40);
  assert.ok(row.reglements >= 10);
  assert.ok(row.commissions >= 29, `commissions attendues ≥ 29, obtenues ${row.commissions}`);

  // Aucun stock négatif, aucune quantité livrée > commandée, aucun montant incohérent.
  const anomalies = await getRequest().query(
    `SELECT
       (SELECT COUNT(*) FROM dbo.article_the WHERE stock_entrepot < 0) AS stock_negatif,
       (SELECT COUNT(*) FROM dbo.dist_stock WHERE quantite_embarquee < 0) AS stock_mobile_negatif,
       (SELECT COUNT(*) FROM dbo.ligne_commande WHERE quantite_livree > quantite_commandee OR quantite_livree < 0) AS quantites_invalides,
       (SELECT COUNT(*) FROM dbo.commande c JOIN dbo.client cl ON cl.id = c.client_id WHERE c.statut = N'EN_ATTENTE' AND c.vdrid IS NOT NULL) AS attente_affectee,
       (SELECT COUNT(*) FROM dbo.commande c WHERE c.statut = N'EN_LIVRAISON' AND c.vdrid IS NULL) AS livraison_sans_distributeur,
       (SELECT COUNT(*) FROM dbo.commande c WHERE c.statut = N'LIVREE' AND NOT EXISTS (SELECT 1 FROM dbo.ligne_commande l WHERE l.cmd_id = c.cmd_id AND l.quantite_livree > 0)) AS livrees_vides`,
  );
  const a = anomalies.recordset[0];
  assert.equal(a.stock_negatif, 0);
  assert.equal(a.stock_mobile_negatif, 0);
  assert.equal(a.quantites_invalides, 0);
  assert.equal(a.attente_affectee, 0);
  assert.equal(a.livraison_sans_distributeur, 0);
  assert.equal(a.livrees_vides, 0);

  // MongoDB : une fiche par article, index unique présent, index d'audit présents.
  const db = getMongo();
  const productCount = row.articles;
  const ficheCount = await db.collection(collections.fiches).countDocuments();
  assert.equal(ficheCount, productCount);
  const indexes = await db.collection(collections.fiches).indexes();
  assert.ok(indexes.some((idx) => idx.unique === true && idx.key.articleId === 1));
  const auditCount = await db.collection(collections.audits).countDocuments();
  assert.ok(auditCount >= 20, `journaux d'audit attendus ≥ 20, obtenus ${auditCount}`);
  const syncIndexes = await db.collection(collections.syncLogs).indexes();
  assert.ok(syncIndexes.some((idx) => idx.key.timestamp === -1));
});
