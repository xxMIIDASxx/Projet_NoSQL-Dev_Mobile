# 03 — Données, intégrité & sécurité

## 1. SQL Server — schéma relationnel (12 tables)

Script : `database/sqlserver/01_schema.sql` (idempotent, index `IX_*` / `UX_*` créés séparément).

| # | Table | Rôle | Points clés |
|---|-------|------|-------------|
| 1 | `zone` | Zone géographique | `nom` unique |
| 2 | `secteur` | Secteur commercial d'une zone | FK `zone_id`, unicité `(zone_id, libelle)` |
| 3 | `utilisateur` | Comptes (tous rôles) | `email` unique, `mot_de_passe_hash` bcrypt, `role` ∈ CLIENT/DISTRIBUTEUR/ADMIN, `actif`, `zone_id` |
| 4 | `client` | Extension client (1-1 utilisateur) | `nom_commerce`, `adresse`, `secteur_id`, `ville` |
| 5 | `distributeur` | Extension distributeur (1-1 utilisateur) | `vdrid` unique, `matricule_vehicule`, `objectif_mensuel`, `plafond_credit`, `statut_tournee` |
| 6 | `dist_sect` | Affectation distributeur ↔ secteurs (N-N) | PK composite, FK `vdrid`, `sct_id` |
| 7 | `article_the` | Catalogue (référence, libellé, famille, origine, conditionnement, poids, prix TTC, TVA, `image_url`, stock entrepôt, actif) | `ref_the` unique, `stock_entrepot >= 0` ; 48 produits du catalogue officiel |
| 8 | `dist_stock` | Stock mobile par distributeur et article | PK `(vdrid, article_id)`, `quantite_embarquee >= 0` |
| 9 | `commande` | En-tête de commande | `numero` unique, statut, `client_id`, `vdrid`, `adresse_livraison`, `mode_source` |
| 10 | `ligne_commande` | Lignes de commande | `quantite_commandee`, `quantite_livree`, `prix_unitaire_applique`, `total_commande` |
| 11 | `reglement` | Encaissements en espèces (partiels ou totaux) | `montant_paye`, `reste_a_payer`, `mode_paiement` (`CHECK` : `ESPECES` ou `CARTE` — l'API n'accepte que `ESPECES`), `date_reglement` |
| 12 | `commission` | Commission acquise par livraison et par article | `vdrid`, `article_id`, `quantite_livree`, `montant_unitaire`, `montant_commission` |

### Intégrité et concurrence

- **Clés étrangères** sur toutes les relations ; contraintes `CHECK` (statuts, montants ≥ 0, quantités ≥ 0, notes 1..5).
- **Anti-survente** : la création de commande, l'affectation, la livraison et l'annulation s'exécutent dans une transaction `SERIALIZABLE` avec lecture `WITH (UPDLOCK, HOLDLOCK)` du stock. Conditional update `WHERE stock >= @qty` : si 0 ligne touchée → `409 STOCK_INSUFFISANT`.
- **Livraison partielle** : `quantite_livree` ≤ `quantite_commandee` ; `quantite_restante` est calculée ; le montant livré (`montant_livre`) sert de base au paiement et aux commissions.
- **Règlements** : somme des règlements ≤ montant livré ; `reste_a_payer` historisé à chaque règlement ; `statut_paiement` dérivé (`IMPAYE`, `PARTIEL`, `PAYE`).
- **Commissions** : recalculées à partir de la grille (`commission` par distributeur × article) ; grille modifiable par l'admin (`PUT /admin/commissions/:vdrid`).

## 2. MongoDB — contenus & télémétrie (base `sultan_tea`)

| Collection | Contenu | Index |
|------------|---------|-------|
| `fiches_the` | Fiche éditoriale par `articleId` : accroche, histoire, terroir, notes de dégustation, intensité, température/temps d'infusion, bienfaits, conseils, conservation, tags, `noteMoyenne`, `nombreAvis`, `avis[]` | `articleId` unique |
| `audit_logs` | Journal d'audit : `action`, `acteur{id,email,role}`, `cible`, `details`, `statut`, `ip`, `method`, `path`, `timestamp` | `timestamp` décroissant, `action`, `acteur.id` |
| `sync_logs` | Historique des synchronisations mobiles : `userId`, `role`, `type`, `statut`, `stats`, `appareil`, `timestamp` | `timestamp` décroissant, `userId` |

- Le backend utilise le pilote officiel `mongodb` ; la base est **optionnelle au démarrage** : si Mongo est indisponible, le catalogue SQL reste servi (fiches absentes) et les journaux d'audit sont perdus silencieusement sans bloquer les transactions SQL.
- `npm run db:reconcile` détecte et supprime les fiches orphelines (article supprimé côté SQL).

## 3. Redis — cache & coordination

| Clé | Type | TTL | Usage |
|-----|------|-----|-------|
| `sultan:catalog:v1` | String JSON | 120 s | Catalogue complet (invalidé à chaque mutation admin) |
| `sultan:product:v1:<id>` | String JSON | 120 s | Fiche produit |
| `sultan:jwt:revoked:<jti>` | String | = durée restante du jeton | Révocation immédiate (logout, suspension) |
| `sultan:lock:stock:<articleId>` | String (SET NX PX) | court | Verrou coopératif anti-concurrence autour des transactions de stock |
| `sultan:leaderboard:<période>` | Sorted Set | — | Classement des distributeurs par CA livré (`all`, `YYYY-MM`) |

- **Dégradation fail-open** : toute erreur Redis est ignorée (cache, verrou, révocation) ; la base SQL reste la référence. Le classement retombe sur un calcul SQL (`source: 'sql'`).
- Les verrous Redis ne remplacent pas les verrous SQL : ils réduisent la contention, la garantie d'intégrité est dans SQL Server.

## 4. Comptes et moindres privilèges

| Système | Compte | Droits |
|---------|--------|--------|
| SQL Server (Docker / prod) | `sultan_api` | `db_datareader` + `db_datawriter` sur `SultanTea` ; `DENY ALTER/CREATE` (aucun DDL) — script `docker/sqlserver/02_security.sql` |
| SQL Server (admin) | `sa` (Docker) / compte Windows (LocalDB) | Réservé à `db:setup` et aux sauvegardes ; jamais utilisé par l'API |
| MongoDB (Docker) | `sultan_root` (admin) | Création du replica set et des utilisateurs uniquement |
| MongoDB (API) | `sultan_app` | rôle `readWrite` sur `sultan_tea` uniquement |
| Redis (Docker) | `sultan_api` (ACL) | clés `~sultan:*` uniquement, mot de passe dédié ; `default` protégé par mot de passe pour l'administration/réplication |

## 5. Sécurité applicative

- **Mots de passe** : hachage bcrypt (coût 10), jamais renvoyés par l'API ; longueur minimale 8 caractères à la création.
- **JWT** : signature HMAC, `iss`/`aud` vérifiés, expiration 12 h, `jti` pour révocation ; en production, `assertProductionSecrets()` refuse de démarrer si le secret JWT < 32 caractères ou si les mots de passe DB sont absents.
- **RBAC** : `requireAuth` valide le jeton, recharge l'utilisateur en SQL et rejette les comptes inactifs ; `requireRole('ADMIN' | 'DISTRIBUTEUR')` protège les routeurs ; les services vérifient en plus la propriété des ressources (un client ne lit que ses commandes, un distributeur que ses commandes/secteurs).
- **Inscription** : `POST /auth/register` crée toujours un `CLIENT` ; aucun rôle n'est accepté depuis le corps de la requête.
- **Validation** : toutes les entrées sont validées (types, bornes, listes blanches) ; les requêtes SQL utilisent des paramètres typés (`sql.Int`, `sql.NVarChar`, `sql.Decimal`).
- **Transport & en-têtes** : Helmet, CORS restreignable par `CORS_ORIGINS`, JSON limité à 512 ko.
- **Limitation de débit** : limiteur global sur `/api` et limiteur renforcé sur `/auth/login` et `/auth/register`.
- **Journal d'audit** : chaque opération sensible (connexion, inscription, création/modification produit, transfert de stock, affectation, prise en charge, livraison, paiement, annulation, suspension, zone/secteur, grille de commissions) est tracée dans MongoDB avec acteur, IP, méthode, chemin, cible et détail.
- **Mobile** : jeton stocké dans AsyncStorage (contexte applicatif de démonstration) ; en production, utiliser `expo-secure-store` et HTTPS. Le trafic HTTP en clair n'est autorisé que pour le test LAN (plugin `withAndroidCleartextTraffic`).

## 6. Sauvegarde & restauration

| Base | Sauvegarde | Fréquence | Restauration |
|------|------------|-----------|--------------|
| SQL Server | `BACKUP DATABASE SultanTea` (complète) + `BACKUP LOG` (différentielles/journal selon modèle `FULL`) | Complète quotidienne 02h00, journal toutes les 15 min | `RESTORE DATABASE … WITH NORECOVERY` puis `RESTORE LOG … WITH RECOVERY` |
| MongoDB | `mongodump --uri … --gzip` sur un secondaire | Quotidienne 02h30, rétention 7 jours | `mongorestore --gzip --drop` |
| Redis | AOF `everysec` + réplica | Continu | Reconstruction automatique depuis SQL/Mongo (cache) ; réplica promu par Sentinel |

Exemple SQL Server (Docker) :

```powershell
docker exec sultan-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "<SA_PASSWORD>" -C `
  -Q "BACKUP DATABASE SultanTea TO DISK = N'/var/opt/mssql/backup/SultanTea_full.bak' WITH INIT, COMPRESSION, CHECKSUM"
```

Exemple MongoDB :

```powershell
docker exec sultan-mongo1 mongodump --uri "mongodb://sultan_root:<PASSWORD>@localhost:27017/sultan_tea?authSource=admin&directConnection=true" --gzip --archive=/tmp/sultan_tea.gz
docker cp sultan-mongo1:/tmp/sultan_tea.gz .\backups\sultan_tea_$(Get-Date -Format yyyyMMdd).gz
```

> Les sauvegardes doivent être stockées hors du serveur applicatif (partage réseau, stockage objet chiffré) et testées par une restauration périodique.
