# 02 — Référence API

Base : `http://<hôte>:4000/api` — réponses JSON. Sauf mention contraire, un jeton `Authorization: Bearer <jwt>` est requis.

## Conventions

| Élément | Format |
|---------|--------|
| Succès | `{ "data": …, "meta"?: …, "message"?: "…" }` |
| Erreur | `{ "error": { "code": "…", "message": "…", "details"?: [{ "champ", "message" }] } }` |
| JWT | `iss=sultan-tea-api`, `aud=sultan-tea-mobile`, `sub=<userId>`, `role`, `jti`, expiration `12h` |
| Rôles | `CLIENT`, `DISTRIBUTEUR`, `ADMIN` |
| Statuts commande | `EN_ATTENTE`, `EN_LIVRAISON`, `LIVREE`, `ANNULEE` |
| Statuts paiement | `NON_APPLICABLE`, `IMPAYE`, `PARTIEL`, `PAYE` |
| Modes de paiement | `ESPECES` (seul mode accepté) · `CARTE` affiché « Bientôt » dans l'application et **refusé** par l'API (400) pour l'instant |

**Contrôle d'accès** : le rôle est relu en base à chaque requête ; un compte suspendu (`actif = 0`) est rejeté immédiatement. Les routes `/distributor/*` exigent `DISTRIBUTEUR`, `/admin/*` exigent `ADMIN`.

## Santé

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/health/live` | public | Vivacité du processus |
| GET | `/health` | public | État SQL Server, MongoDB, Redis + latences |

## Authentification — `/auth`

| Méthode | Route | Accès | Corps / Réponse |
|---------|-------|-------|-----------------|
| GET | `/registration-options` | public | `{ zones:[{id,nom,secteurs:[{sctId,libelle,ville,zoneNom}]}] }` — secteurs proposés à l'inscription client |
| POST | `/register` | public | `{ email, password, nomComplet, telephone?, nomCommerce, adresse, secteurId? }` → crée un **CLIENT** uniquement ; renvoie `{ token, user }` |
| POST | `/login` | public | `{ email, password }` → `{ token, user }` |
| POST | `/logout` | authentifié | Révoque le `jti` du jeton dans Redis |
| GET | `/me` | authentifié | Profil complet : `id, email, role, nomComplet, telephone, actif, zoneId, client{…}, distributeur{…}, secteurs[]` |
| PATCH | `/me` | authentifié | `nomComplet?, telephone?, nomCommerce?, adresse?, secteurId?` (client) ; `nom?, prenom?` (distributeur) |

Aucune inscription distributeur/admin n'est possible publiquement : ces comptes sont créés par un administrateur.

## Catalogue — `/products` (authentifié, tous rôles)

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/products?famille=&recherche=&disponible=` | Catalogue actif (48 produits issus du HTML fourni : `Green Tea`, `Infusions`, `Iced Tea`, `Black Tea`, `Packs & Extras`) avec `imageUrl` (photo officielle), disponibilité et note moyenne (`fiche.noteMoyenne`, `fiche.nombreAvis`). Filtres : `search`/`recherche`, `famille`, `disponible` |
| GET | `/products/:id` | Fiche complète : produit + `fiche` MongoDB (`histoire`, `terroir`, `notesDegustation`, `intensite`, `temperatureInfusion`, `tempsInfusion`, `bienfaits`, `conseils`, `conservation`, `tags`, `accroche`) + `avis[]` |
| POST | `/products/:id/reviews` | `{ note: 1..5, commentaire }` — ajoute un avis (client) et recalcule la note moyenne |

## Commandes — `/orders` (authentifié)

| Méthode | Route | Rôle | Description |
|---------|-------|------|-------------|
| POST | `/orders` | CLIENT | `{ lignes:[{ articleId, quantite }], adresseLivraison, note? }` → commande `EN_ATTENTE`, stock entrepôt réservé/décrémenté en transaction |
| GET | `/orders/mine` | CLIENT | Historique du client connecté (reçus numériques) |
| GET | `/orders/:id` | CLIENT (la sienne), ADMIN, DISTRIBUTEUR (assigné) | Détail complet : `lignes[]` (`quantiteCommandee`, `quantiteLivree`, `quantiteRestante`), `reglements[]`, `montantLivre`, `totalPaye`, `resteAPayer`, `statutPaiement` |
| POST | `/orders/:id/cancel` | CLIENT (la sienne), ADMIN | Annule une commande `EN_ATTENTE` ou `EN_LIVRAISON` et restitue le stock (entrepôt ou véhicule) |

## Espace distributeur — `/distributor` (rôle DISTRIBUTEUR)

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/overview` | KPI : `chiffreAffairesMois, objectifMensuel, progression, resteAObjectif, commissionsMensuelles, commissionTotale, nombreLivraisons, commandesALivrer, commandesDisponibles, stockUnites, stockValeur, nombreClients, rang, nombreDistributeurs` + `dernieresLivraisons` |
| GET | `/route` | Feuille de tournée : commandes affectées / à livrer |
| GET | `/clients` | Clients des secteurs du distributeur |
| GET | `/stock` | Stock mobile par article (`quantiteEmbarquee`, valeur) |
| GET | `/commissions?mois=YYYY-MM` | Commissions du mois, cumul, détail par article, grille unitaire |
| GET | `/history` | Historique des livraisons |
| POST | `/orders/:id/claim` | Prend en charge une commande `EN_ATTENTE` non affectée d'un de ses secteurs → `EN_LIVRAISON` |
| POST | `/orders/:id/deliver` | `{ lignes:[{ ligneId, quantiteLivree }], paiement:{ montant, modePaiement } }` — livraison totale/partielle ; `quantiteLivree` ∈ `[0, quantiteCommandee]`, au moins une unité ; `montant` ≤ montant livré ; `modePaiement` = `ESPECES` uniquement (défaut). Enregistre règlement éventuel, commissions, classement |
| POST | `/orders/:id/payments` | `{ montant, modePaiement }` — encaissement partiel/total en **espèces** du reste dû d'une commande `LIVREE` (`CARTE`, `CHEQUE`, `VIREMENT` → 400) |

## Administration — `/admin` (rôle ADMIN)

### Pilotage & utilisateurs

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/dashboard` | KPI globaux, `ventesParSecteur[]`, `ventesParFamille[]`, `evolutionMensuelle[]`, `stockFaible[]`, `classementMois[]`, `recentes[]`, `auditsRecents[]` |
| GET | `/users?role=&recherche=` | Comptes : `id, userId, email, role, nomComplet, telephone, actif, dateCreation, details{…}` — pour un distributeur `id = details.vdrid` |
| POST | `/distributeurs` | `{ email, password, nom, prenom, telephone?, matriculeVehicule?, objectifMensuel?, plafondCredit?, secteurIds[min 1] }` |
| PATCH | `/distributeurs/:vdrid` | `{ nom?, prenom?, telephone?, matriculeVehicule?, objectifMensuel?, plafondCredit?, secteurIds?, statutTournee? }` |
| POST | `/admins` | `{ email, password, nomComplet, telephone?, zoneId? }` |
| PATCH | `/users/:userId/status` | `{ actif: boolean }` — suspend ou réactive (révocation immédiate) |

### Catalogue

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/products` | Tous les produits (actifs et archivés) + stock entrepôt |
| GET | `/products/:id` | Détail produit + fiche |
| POST | `/products` | `{ refThe, libelle, famille, origine?, conditionnement, poidsGrammes?, prixUnitaire, tva?, stockEntrepot?, imageUrl?, actif?, fiche? }` (`imageUrl` ≤ 500 caractères ; les 48 produits du catalogue ont déjà leur photo locale) |
| PUT | `/products/:id` | Même corps (sans `stockEntrepot`, modifié uniquement par transferts/commandes) ; `fiche` mise à jour dans MongoDB |
| DELETE | `/products/:id` | **Archivage** logique (`actif = 0`) ; l'historique est conservé |

### Stock, zones, commandes, commissions

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/stock` | `{ produits[], stockDistributeurs[], totaux{unitesEntrepot, unitesDistribuees, valeurEntrepot, valeurDistribuee} }` |
| POST | `/stock/transfer` | `{ distributeurId: vdrid, items:[{ articleId, quantite }] }` — transfert entrepôt → véhicule (transaction) |
| GET | `/zones` | Zones avec `secteurs[]` (nombre de clients et de distributeurs) |
| POST / PATCH | `/zones`, `/zones/:id` | `{ nom }` |
| POST / PATCH | `/secteurs`, `/secteurs/:id` | `{ libelle, ville, zoneId }` |
| GET | `/orders?statut=&limit=` | Toutes les commandes (filtres) |
| PATCH | `/orders/:id/assign` | `{ distributeurId: vdrid }` — affecte la commande et charge le stock sur le véhicule |
| POST | `/orders/:id/cancel` | Annulation administrateur |
| GET | `/commissions?month=YYYY-MM&vdrid=` | `{ synthese[{vdrid, nom, prenom, chiffreAffaires, commission, livraisons, objectifMensuel}], grille[] }` |
| PUT | `/commissions/:vdrid` | `{ items:[{ articleId, montant }] }` — remplace la grille (montant fixe DH par unité livrée ; 0 = aucune commission) |
| GET | `/reglements?limit=` | Encaissements : `id, cmdId, numeroCommande, montantPaye, resteAPayer, modePaiement` (`ESPECES`), `dateReglement, client, distributeur` |
| GET | `/leaderboard?period=all\|YYYY-MM` | `{ source: 'redis'\|'sql', periode, classement[{rang, vdrid, nom, prenom, matriculeVehicule, chiffreAffaires}] }` |
| GET | `/audit?limit=&action=` | Journal d'audit MongoDB : `id, action, acteur, cible, details, statut, ip, method, path, timestamp` |
| GET | `/sync-logs?limit=` | Historique des synchronisations mobiles : `userId, role, type, statut, stats, appareil, timestamp` |

## Synchronisation — `/sync` (authentifié)

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/sync/bootstrap` | Instantané cohérent selon le rôle : profil, catalogue, commandes, stock, dashboard/zones… Journalisé dans `sync_logs` (MongoDB) et mis en cache local par l'application |

## Exemples

```bash
# Connexion
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"client@sultantea.ma","password":"Demo@1234"}'

# Catalogue
curl http://localhost:4000/api/products \
  -H "Authorization: Bearer $TOKEN"

# Créer une commande (client)
curl -X POST http://localhost:4000/api/orders \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"lignes":[{"articleId":1,"quantite":2}],"adresseLivraison":"12 rue Atlas, Casablanca","note":"Livrer le matin"}'

# Prendre en charge puis livrer partiellement avec paiement partiel (distributeur)
# <orderId> et <ligneId> sont fournis par GET /api/orders/:id
curl -X POST http://localhost:4000/api/distributor/orders/<orderId>/claim -H "Authorization: Bearer $TOKEN_DIST" -H "Content-Type: application/json" -d '{}'
curl -X POST http://localhost:4000/api/distributor/orders/<orderId>/deliver \
  -H "Authorization: Bearer $TOKEN_DIST" -H "Content-Type: application/json" \
  -d '{"lignes":[{"ligneId":<ligneId>,"quantiteLivree":1}],"paiement":{"montant":50,"modePaiement":"ESPECES"}}'

# Affecter une commande EN_ATTENTE (admin) — distributeurId = vdrid (ex. VDR-001)
curl -X PATCH http://localhost:4000/api/admin/orders/<orderId>/assign \
  -H "Authorization: Bearer $TOKEN_ADMIN" -H "Content-Type: application/json" \
  -d '{"distributeurId":"VDR-001"}'
```

> Les identifiants (`ligneId`, `cmdId`, `vdrid`, `articleId`) sont ceux renvoyés par l'API après `db:seed`.
