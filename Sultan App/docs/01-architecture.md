# 01 — Architecture générale

## 1. Contexte

**Sultan Tea** est une plateforme mobile de vente et de distribution de thé (marque burgundy `#690811`, or, crème `#FAF4E8`).
Une **application React Native unique** sert trois rôles — `CLIENT`, `DISTRIBUTEUR`, `ADMIN` — avec une authentification obligatoire.
L'application est inspirée des fonctionnalités de `Cafimaz\app` (catalogue, panier, tournées, encaissements, pilotage) et adaptée aux contraintes Sultan Tea :
**mobile-first**, **zéro papier**, **supervision de bout en bout depuis un téléphone**.

## 2. Vue d'ensemble

```
┌──────────────────────────────────────────────────────────────────────┐
│                    APPLICATION MOBILE (Android / iOS / Web)         │
│  Expo SDK 58 · React Native 0.88 · React 19 · React Navigation 7     │
│  Contexte Auth (JWT) · Panier · Toasts · Cache hors-ligne AsyncStorage│
└───────────────────────────────┬──────────────────────────────────────┘
                                │ HTTPS/HTTP JSON  (Bearer JWT)
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│                       API REST — Node.js / Express                   │
│  /api/auth   /api/products   /api/orders   /api/distributor          │
│  /api/admin  /api/sync       /api/health                             │
│  Middlewares : Helmet, CORS, rate-limit, JWT + RBAC, validation,     │
│                journal d'audit, gestion d'erreurs normalisée          │
└───────┬───────────────────────┬────────────────────────┬─────────────┘
        │ ACID, transactions    │ Documents, index     │ Cache, verrous,
        ▼                       ▼                      ▼ classement
┌──────────────────┐   ┌────────────────────┐   ┌──────────────────────┐
│  SQL Server 2022 │   │   MongoDB 7 (rs0)  │   │ Redis 7 + Sentinelles│
│  12 tables       │   │ fiches_the         │   │ catalog cache (TTL)  │
│  intégrité, FK   │   │ avis (embarqués)   │   │ révocation JWT (jti) │
│  stock, commandes│   │ audit_logs         │   │ verrous stock        │
│  règlements      │   │ sync_logs          │   │ leaderboard (ZSET)   │
└──────────────────┘   └────────────────────┘   └──────────────────────┘
```

### Pourquoi trois bases ?

| Base | Rôle | Pourquoi elle |
|------|------|---------------|
| **SQL Server** | Source de vérité transactionnelle | Commandes, lignes, stock entrepôt/mobile, règlements, commissions : règles strictes, clés étrangères, transactions ACID, verrous `UPDLOCK/HOLDLOCK` pour empêcher la sur-vente. |
| **MongoDB** | Contenus riches et télémétrie | Fiches de dégustation (textes longs, notes, tags, avis), journal d'audit et historique de synchronisation : schéma souple, lecture rapide par document, index TTL/date. |
| **Redis** | Performance et coordination | Cache catalogue (TTL 120 s), révocation immédiate des JWT, verrous distribués de stock, classement distributeurs (sorted set). L'API reste fonctionnelle si Redis est indisponible (**dégradation fail-open**). |

## 3. Architecture mobile

### Navigation (React Navigation 7)

```
NavigationContainer
└─ Stack racine
   ├─ (non connecté) Login · Register
   └─ (connecté) Main
        ├─ CLIENT  → Tabs : ClientCatalogue · ClientCart · ClientOrders · ClientProfile
        │             Stack : ProductDetail · ClientCart · Checkout · OrderDetail · ProfileEdit
        ├─ DISTRIBUTEUR → Tabs : CourierHome · CourierOrders · CourierStock ·
        │                        CourierSectors · CourierProfile
        │             Stack : CourierOrderDetail · CourierCommissions
        └─ ADMIN   → Tabs : AdminHome · AdminCatalog · AdminStock · AdminTeam · AdminProfile
                      Stack : AdminOrders · AdminPayments · AdminCommissions ·
                              AdminCommissionEditor · AdminAudit · AdminSync · AdminZones ·
                              ProductForm · AdminDistributeurForm · AdminAccountForm ·
                              OrderDetail · ProfileEdit
```

### Organisation `mobile/`

```
mobile/
├─ App.js                     Providers, polices, navigation par rôle
├─ app.json / eas.json        Configuration Expo, icônes, plugin cleartext HTTP
├─ android/                   Projet natif prébuildé (Gradle) → APK
├─ assets/                    Logo Sultan Tea, photos officielles des 48 produits (WebP locaux)
└─ src/
   ├─ theme/                  Palette, typographie (Playfair Display + DM Sans), espacements
   ├─ lib/
   │   ├─ api.js              Client HTTP, normalisation URL serveur, gestion 401
   │   ├─ storage.js          AsyncStorage (jeton, URL serveur, panier, instantanés)
   │   ├─ format.js           Formats DH/dates, statuts, modes de paiement, rôles
   │   └─ productArt.js       Photos locales des 48 produits (référence → require)
   ├─ context/                AuthContext · CartContext · ToastContext
   ├─ hooks/                  useApi (repli hors-ligne) · useNetwork · useReloadOnFocus
   ├─ components/             20 composants UI (Screen, AppHeader, Button, Input, Select,
   │                          SheetModal, ProductCard, OrderCard, BarChart, etc.)
   └─ screens/
       ├─ auth/               LoginScreen · RegisterScreen
       ├─ client/             Catalogue · ProductDetail · Cart · Checkout · Orders
       ├─ distributor/        Home · Sectors · Stock · Orders · OrderDetail · Commissions
       ├─ admin/              Dashboard · Catalog · ProductForm · Stock · Team ·
       │                      DistributeurForm · AccountForm · Orders · Payments ·
       │                      Commissions · CommissionEditor · Audit · Sync · Zones
       ├─ OrderDetailScreen.js  (partagé client / admin)
       ├─ ProfileScreen.js      (client / admin)
       └─ ProfileEditScreen.js  (partagé)
```

### Choix techniques

- **Thème** : bordeaux `#690811`, or `#C8A038` / `#E7C873`, crème `#FAF4E8`, encre `#2A211F`. Typographies **Playfair Display** (titres) et **DM Sans** (texte).
- **Langue** : interface intégralement en français, montants en dirhams (`DH`), prix TTC.
- **État** : `AuthContext` (jeton, profil, instantané hors-ligne par rôle, connexion/déconnexion), `CartContext` (panier persistant AsyncStorage), `ToastContext` (notifications non bloquantes).
- **Hors-ligne** : chaque écran de liste utilise `useApi` avec un `fallback` sur l'instantané `GET /api/sync/bootstrap` stocké dans AsyncStorage. Un bandeau « Instantané hors-ligne » informe l'utilisateur. Les actions d'écriture nécessitent le réseau et affichent une erreur explicite.
- **URL du serveur** : `EXPO_PUBLIC_API_URL` (intégrée au bundle) → surcharge enregistrée depuis l'écran de connexion (AsyncStorage) → défaut `http://10.0.2.2:4000/api` sur émulateur Android, `http://localhost:4000/api` ailleurs. L'APK livré intègre `http://192.168.137.1:4000/api` (IP du PC sur son partage de connexion Windows, SSID `OWAIS-LOQ`). L'écran de connexion permet de saisir une autre adresse LAN du PC (`http://<IP_DU_PC>:4000/api`) et de la tester.
- **Images produits** : les **48 produits du catalogue HTML fourni** (`catalog/sultantea-catalogue.html`) sont associés à leurs **photos officielles Sultan Tea** (flux Shopify mis en cache dans `catalog/sultantea-shopify-products.json`), téléchargées en local dans `assets/products/html/` et mappées par `refThe` via `lib/productArt.js` (aucune dépendance réseau à l'affichage). Un produit créé depuis l'administration peut aussi utiliser `imageUrl`.
- **Catalogue officiel** : 48 produits dans 5 familles — `Green Tea` (22), `Infusions` (14), `Iced Tea` (8), `Packs & Extras` (3), `Black Tea` (1), dont 4 en rupture. `npm run catalog:build` régénère les données + photos + mapping mobile ; `npm run catalog:import-html` met à jour SQL Server + MongoDB.
- **Moyens de paiement** : encaissement **en espèces uniquement** (`ESPECES`). La **carte bancaire** est affichée « Bientôt » et désactivée dans l'application ; l'API refuse `CARTE`, `VIREMENT` et `CHEQUE` (400). Les anciens libellés restent lisibles pour d'éventuels règlements historiques.
- **Thème unifié (client, livreur, admin)** : les trois espaces partagent le même habillage — fond crème `#FAF4E8`, cartes papier, dégradés bordeaux/or, en-tête marque (`AppHeader brand`) et **barre d'onglets identique en bas**. L'espace livreur n'a plus de fond blanc ni de menu de gros boutons dorés : ses écrans (Tournée, Commandes, Stock, Secteurs, Profil) utilisent les mêmes composants `Screen`, `Card`, `StatCard`, `ActionTile`, `OrderCard` que le client et l'admin. L'onglet **Tournée** est un tableau de bord (`GET /api/distributor/overview?month=…`) : CA du mois vs objectif, rang, KPI (à livrer, à prendre, commissions, stock embarqué), actions rapides et dernières livraisons ; Commissions et Détail de commande restent des écrans empilés avec retour.
- **Barre d'onglets & barre de navigation système** : l'application est en *edge-to-edge* (barres système transparentes). La barre d'onglets (Catalogue, Panier, Commandes, Profil côté client ; Tournée, Commandes, Stock, Secteurs, Profil côté livreur ; Pilotage, Catalogue, Stock, Équipe, Profil côté admin) lit `useSafeAreaInsets().bottom` et ajoute cet inset à sa hauteur et à son `paddingBottom` : elle **remonte automatiquement au-dessus de la barre de navigation Android** (3 boutons ou gestes) tout en prolongeant son fond papier jusqu'au bord de l'écran. Sans barre de navigation (ou sur le Web), l'inset vaut 0 et la barre conserve sa hauteur de 64 dp.
- **Barre « Configurer l'adresse du serveur » et clavier** : sur l'écran de connexion, cette barre est ancrée en bas de l'écran (hors zone de défilement, `paddingBottom` = inset bas de la barre système). Le hook `src/hooks/useKeyboardHeight.js` écoute le clavier (`keyboardDidShow`/`keyboardDidHide` sur Android, `keyboardWillShow`/`keyboardWillHide` sur iOS) ; quand le clavier s'ouvre, la barre remonte de la hauteur du clavier — plus `insets.bottom` sur Android *edge-to-edge* où la hauteur d'IME est mesurée au-dessus de la barre système — et le formulaire défile au-dessus d'elle. Elle redescend dès la fermeture du clavier.
- **Pas d'`Alert.alert`** : boîte de confirmation maison (`ConfirmModal`) fiable sur Android, iOS et Web.

### Parcours par rôle

| Rôle | Fonctionnalités mobile |
|------|------------------------|
| **CLIENT** | Inscription autonome (email, mot de passe, commerce, secteur) · catalogue officiel de 48 produits avec photos par famille, recherche, disponibilité · fiche produit enrichie (fiche dégustation MongoDB, avis) · panier · commande avec adresse/note · reçu numérique et suivi · annulation tant que la commande n'est pas livrée · profil, adresse, secteur · historique sans papier. |
| **DISTRIBUTEUR** | Tableau de bord (CA du mois, objectif, commissions, rang, stock) · commandes disponibles dans ses secteurs (prise en charge) · tournée · livraison **totale ou partielle** (quantités par ligne) · encaissement **partiel ou total en espèces** (carte bancaire affichée « Bientôt », non encaissable) · stock mobile · clients · grille de commissions · profil. |
| **ADMIN** | Tableau de bord (CA, objectifs, alertes, évolution, ventes par secteur/famille, classement, stock faible, audit) · catalogue (création, modification, archivage, fiche dégustation) · stock entrepôt & transferts vers distributeurs · équipe (clients, distributeurs, admins, suspension/réactivation, création) · commandes (recherche, filtres, affectation à un distributeur, annulation) · règlements · commissions (grille par distributeur, classement) · zones & secteurs · journal d'audit · synchronisations. |

## 4. Architecture backend

```
backend/src/
├─ server.js        Démarrage HTTP, connexions SQL/Mongo/Redis, arrêt propre
├─ app.js           Chaîne Express (Helmet, CORS, JSON, rate-limit, routes, erreurs)
├─ config.js        Configuration typée (.env), clés Redis, contrôles production
├─ db/              sql.js (mssql) · mongo.js (mongodb) · redis.js (ioredis)
├─ middleware/      auth.js (JWT + RBAC + révocation) · validate.js · error.js
├─ routes/          auth · products · orders · distributor · admin · sync · health
├─ services/        auth · catalog · order · distributor · admin · commission · cache · audit
└─ utils/           errors.js (AppError) · helpers.js (asyncHandler, withTransaction…) · mappers.js
```

### Flux clés

1. **Connexion** : `POST /api/auth/login` vérifie bcrypt, émet un JWT (`iss=sultan-tea-api`, `aud=sultan-tea-mobile`, `jti`, `role`) ; chaque requête relit le rôle et le statut `actif` en SQL (suspension immédiate) et vérifie la révocation `jti` dans Redis.
2. **Catalogue** : lecture Redis (`sultan:catalog:v1`), sinon SQL + fiches MongoDB puis remise en cache TTL 120 s. Toute mutation admin invalide le cache.
3. **Commande client** : validation → verrous Redis par article (`sultan:lock:stock:<id>`) → transaction SQL `SERIALIZABLE` : lecture `UPDLOCK` du stock entrepôt, décrément, création commande + lignes → audit MongoDB. Le verrou Redis est une optimisation ; **la garantie anti-survente reste SQL**.
4. **Affectation** : l'admin choisit un distributeur ; le stock est transféré de l'entrepôt vers `dist_stock` du distributeur dans une transaction, la commande passe en `EN_LIVRAISON`.
5. **Livraison** : le distributeur transmet les quantités réellement livrées et le paiement encaissé. La transaction décrémente son stock mobile, met à jour les lignes, enregistre le règlement, calcule les commissions (montant fixe DH / unité livrée selon la grille du distributeur) et met à jour le classement Redis.
6. **Règlements ultérieurs** : `POST /api/distributor/orders/:id/payments` enregistre un encaissement partiel/total sur une commande livrée.
7. **Synchronisation hors-ligne** : `GET /api/sync/bootstrap` renvoie un instantané adapté au rôle et journalise l'opération dans `sync_logs` (MongoDB).

### Conventions d'API

- Succès : `{ "data": …, "meta": …, "message": "…" }`
- Erreur : `{ "error": { "code": "…", "message": "…", "details": […] } }`
- Validation : `400 VALIDATION_ERROR` avec `details: [{ champ, message }]`.
- Codes fréquents : `401 NON_AUTHENTIFIE`, `403 ACCES_REFUSE`, `404 INTROUVABLE`, `409 CONFLIT` (ex. `STOCK_INSUFFISANT`, `STATUT_NON_ANNULEABLE`).
- Sécurité : Helmet, CORS configurable, limiteur global `/api` et limiteur renforcé sur `login`/`register`, mots de passe bcrypt, jetons révocables à la déconnexion.

## 5. Préparation à la montée en charge

- API **sans état** (le JWT porte l'identité, la révocation est partagée via Redis) → plusieurs instances derrière un répartiteur de charge.
- Redis en maître/réplica + 3 Sentinelles (bascule automatique).
- MongoDB en replica set 3 nœuds (tolérance à 1 panne, lectures configurables).
- SQL Server : sauvegardes complètes/différentielles/journal, stratégie de reprise détaillée dans `04-deploiement-ha.md`.
- Le mobile limite les appels grâce au cache local et au TTL catalogue.

Voir aussi : [02-api.md](02-api.md) · [03-donnees-securite.md](03-donnees-securite.md) · [04-deploiement-ha.md](04-deploiement-ha.md) · [05-scenario-demo.md](05-scenario-demo.md) · [06-plan-tests.md](06-plan-tests.md) · [07-presentation.md](07-presentation.md)
