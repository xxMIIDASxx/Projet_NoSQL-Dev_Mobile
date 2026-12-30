# 05 — Scénario de démonstration (soutenance)

Durée conseillée : 8 à 10 minutes. Deux options : **tout sur téléphone** (APK) ou **téléphone + curl/Postman**.
Comptes de démonstration (mot de passe unique : `Demo@1234`) :

| Rôle | Email | Notes |
|------|-------|-------|
| Admin | `admin@sultantea.ma` | Accès complet. Co-admin : `direction@sultantea.ma` |
| Client | `client@sultantea.ma` | Client « Épicerie… » ; autres : `atelier@`, `riad@`, `comptoir@` |
| Distributeur | `youssef@sultantea.ma` | Véhicule, objectif et secteurs affectés ; autres : `salma@`, `karim@` |

## 0. Préparation (avant la soutenance)

```powershell
cd "Sultan App\backend"
npm run db:setup -- --drop
npm run db:seed
npm start                          # http://192.168.137.1:4000/api/health (partage de connexion Windows)
```

- Vérifier `http://192.168.137.1:4000/api/health` → `status: ok`, 3 services `ok`.
- Téléphone Android connecté au partage de connexion Windows du PC (`OWAIS-LOQ`, IP PC `192.168.137.1`) ou au même Wi-Fi, avec l'APK `Sultan App\dist\SultanTea.apk` installé (URL par défaut intégrée : `http://192.168.137.1:4000/api`).
- Garder un second téléphone / emulateur ou utiliser curl pour le second rôle (la démo est plus fluide avec 2 appareils, mais un seul suffit : se déconnecter / reconnecter).

## 1. Pitch (30 s)

« Sultan Tea digitalise la vente et la distribution de thé : une seule application mobile, trois rôles, aucune impression papier. SQL Server garantit les transactions de stock et de commande, MongoDB porte les fiches de dégustation et l'audit, Redis accélère le catalogue, révoque les jetons, verrouille le stock et calcule le classement des distributeurs. »

## 2. Parcours CLIENT (2 min) — `client@sultantea.ma`

1. Connexion → onglet **Catalogue** : les **48 produits officiels** avec leur **photo** classés par famille (`Green Tea`, `Infusions`, `Iced Tea`, `Packs & Extras`, `Black Tea`), recherche (ex. « menthe », « verveine »), badge « Indisponible » si stock entrepôt nul (4 produits en rupture).
2. Ouvrir une fiche (ex. `Al Ambar Gunpowder Green Tea`, `TH0010`) : photo officielle, prix TTC, fiche de dégustation (MongoDB : histoire, terroir, notes, intensité, température, bienfaits, conservation), avis, sélection de quantité → **Ajouter au panier**.
3. Onglet **Panier** : quantités modifiables, total, **Passer commande**.
4. **Checkout** : adresse de livraison préremplie depuis le profil, note éventuelle → **Confirmer la commande**.
5. Le **reçu numérique** s'ouvre : numéro `CMD-…`, statut « En attente », montant, adresse. Aucun papier n'est nécessaire.
6. Onglet **Commandes** : filtres (En attente / En route / Livrées / Annulées), recherche ; le reçu reste consultable.
7. **Profil** : informations, adresse, secteur (modifiable via « Modifier mes informations »).

À montrer aussi : déconnexion puis **Créer un compte** (inscription client uniquement, choix du secteur).

## 3. Parcours ADMIN (3 min) — `admin@sultantea.ma`

1. **Pilotage** : CA du mois, objectif, commandes à affecter, en tournée, encaissé, commissions, graphiques (évolution mensuelle, ventes par secteur et famille), classement, stock faible, dernières commandes, audit récent.
2. Tuile **Commandes** → filtre « Attente » : ouvrir la commande passée à l'étape 2 → **Affecter à un distributeur** (ex. Youssef) → statut « En livraison », le stock est transféré sur son véhicule.
3. Onglet **Catalogue** : modifier un prix ou créer un thé (référence, TTC, TVA, fiche de dégustation), archiver un produit (désactivation logique, historique conservé).
4. Onglet **Stock** : totaux entrepôt / véhicules, **Nouveau transfert** (choisir un distributeur, ajouter des lignes, valider), onglet « Véhicules ».
5. Onglet **Équipe** : comptes clients/distributeurs/admins, création d'un distributeur (secteurs multiples obligatoires) ou d'un admin, suspension/réactivation (révocation immédiate).
6. Retour au **Pilotage** → tuiles : **Règlements** (encaissements, restes dus), **Commissions** (synthèse par distributeur, classement Redis/SQL, modification de la grille par distributeur), **Zones & secteurs** (création zone/secteur), **Journal d'audit** (traçabilité MongoDB : acteur, action, cible, IP, détails), **Synchronisations** (historique mobile).

## 4. Parcours DISTRIBUTEUR (2 min) — `youssef@sultantea.ma`

1. **Onglet Tournée (espace livreur)** : CA du mois vs objectif, rang, commissions, commandes à livrer/disponibles, stock embarqué, dernières livraisons — même thème et mêmes onglets que le client et l'admin.
2. **Commandes** : onglet « À livrer » → la commande affectée par l'admin → **Prendre en charge** si elle est encore en attente, sinon directement le détail.
3. **Livrer** : ajuster une quantité à la baisse pour démontrer une **livraison partielle**, saisir un **montant encaissé partiel** (ex. la moitié), laisser le mode **Espèces** (la **Carte bancaire** est grisée avec le badge « **Bientôt** », non sélectionnable) → **Confirmer la livraison**. Statut « Livrée », paiement « Partiel ».
4. Rouvrir la commande livrée : **Encaisser le solde** en espèces → paiement « Payé ». Côté admin, l'écran **Règlements** affiche les montants en espèces et la carte « Bientôt » ; le filtre ne propose que les modes actifs.
5. **Stock** : stock mobile décrémenté des quantités livrées. **Secteurs** : clients et tournée. **Commissions** : commission du mois calculée sur les unités livrées.
6. Côté admin (rafraîchir **Règlements**, **Commissions**, **Pilotage**) : les deux règlements, la commission et le classement sont à jour.

## 5. Démonstration technique (1 min 30)

- `GET /api/health` : SQL Server, MongoDB, Redis + latences.
- **Anti-survente** : `npm test` (22 tests d'intégration) — détaille les scénarios (stock insuffisant, concurrence, rôles, révocation JWT, annulation, livraison partielle, commissions, transferts…).
- **Audit MongoDB** : `GET /api/admin/audit` ou écran Journal d'audit → chaque action de la démo y figure.
- **Redis** : `redis-cli KEYS "sultan:*"` (cache catalogue `sultan:catalog:v1`, leaderboard `sultan:leaderboard:…`, jetons révoqués `sultan:jwt:revoked:*`).
- **Résilience** : arrêter Redis ou MongoDB (facultatif) → l'API continue de répondre grâce à SQL Server (dégradation fail-open).
- **Hors-ligne** : activer le mode avion dans l'application → bandeau « Instantané hors-ligne » sur les listes (données du dernier `bootstrap`).

## 6. Messages clés à conclure

- Une seule application, trois rôles, zéro papier.
- Polyglottisme assumé : chaque base est utilisée pour ce qu'elle fait le mieux, avec une source de vérité transactionnelle unique.
- Sécurité : bcrypt, JWT + RBAC relu en base, révocation Redis, moindres privilèges SQL/Mongo/Redis, audit systématique.
- Prêt pour la charge : API sans état, Redis Sentinel, MongoDB replica set, plan de sauvegarde SQL documenté.
- Limites honnêtes : APK signé en debug (démonstration), pas de HTTPS sur le LAN, paiement en espèces uniquement (la carte bancaire est annoncée « Bientôt », sans passerelle de paiement en ligne), pas de file d'attente d'écritures hors-ligne.
