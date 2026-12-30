# 07 — Trame de présentation (10–12 diapositives)

> Support projet : `Rapport_Projet_Sultan_Tea.pdf` (à la racine de `Sultan App`). Cette trame sert de fil rouge pour la soutenance orale.

## Diapositive 1 — Titre

**Sultan Tea — Plateforme mobile de vente et distribution de thé**
Application React Native · SQL Server · MongoDB · Redis
Nom de l'étudiant · encadrant · année universitaire · logo Sultan Tea.

## Diapositive 2 — Problématique & objectifs

- Distribution de thé multi-zones, plusieurs distributeurs, clients commerces.
- Constats : commandes et stocks suivis manuellement, pas de traçabilité des encaissements, pas de visibilité pour les livreurs, aucun outil de pilotage mobile.
- Objectif : **une application mobile**, trois rôles, zéro papier ; pilotage en temps réel ; intégrité des stocks et des règlements.

## Diapositive 3 — Acteurs & fonctionnalités

| Client | Distributeur | Administrateur |
|--------|--------------|----------------|
| Inscription autonome, catalogue officiel de 48 produits avec photos, fiche dégustation, panier, commande, reçu numérique, annulation, profil | Tournée, prise en charge, livraison totale/partielle, encaissement partiel/total **en espèces** (carte bancaire affichée « Bientôt »), stock mobile, commissions vs objectif, clients | Pilotage, catalogue & prix, transferts de stock, équipe & rôles, affectation des commandes, règlements, grilles de commissions, zones, audit, synchronisations |

## Diapositive 4 — Architecture applicative

Schéma : Application mobile (Expo/React Native) → API REST Node.js/Express → SQL Server + MongoDB + Redis.
Insister sur : API sans état, JWT, RBAC relu en base, cache local mobile.

## Diapositive 5 — Architecture mobile

- React Navigation 7 : stack racine + onglets par rôle.
- Contexte Auth / Panier / Toasts ; hooks `useApi` (repli hors-ligne), `useNetwork`.
- 20 composants UI réutilisables ; thème burgundy/or/crème ; Playfair Display + DM Sans.
- Catalogue : 48 produits du fichier HTML fourni, chacun avec sa photo officielle Sultan Tea embarquée localement (WebP) ; fiches françaises enrichies (MongoDB) et tags français pour la recherche.
- Écran de connexion avec serveur configurable (LAN) ; APK Android généré localement.

## Diapositive 6 — Polyglottisme : quel SGBD pour quoi ?

| SQL Server | MongoDB | Redis |
|------------|---------|-------|
| 12 tables, FK, CHECK, transactions `SERIALIZABLE`, verrous `UPDLOCK` | `fiches_the`, `audit_logs`, `sync_logs` : contenus éditoriaux, journal, télémétrie | Cache catalogue, révocation JWT, verrous stock, classement ZSET |

Message : la cohérence est **une seule fois** (SQL) ; MongoDB et Redis apportent richesse et performance sans compromettre l'intégrité.

## Diapositive 7 — Intégrité & anti-survente

Workflow commande → affectation → livraison → règlement.
Mécanisme : verrou Redis (contention) puis transaction SQL `SERIALIZABLE` + `UPDLOCK` + mise à jour conditionnelle du stock. Preuve : test « stock insuffisant » et concurrence.

## Diapositive 8 — Sécurité

- bcrypt, JWT `iss/aud/jti`, expiration 12 h, révocation Redis au logout et à la suspension.
- Moindres privilèges : `sultan_api` SQL (datareader/datawriter, DDL interdit), `sultan_app` MongoDB (readWrite sur `sultan_tea`), ACL Redis limitée à `sultan:*`.
- Helmet, CORS, rate limiting, validation typée, audit systématique.

## Diapositive 9 — Démonstration live

Renvoi vers `05-scenario-demo.md` : commande client → affectation admin → livraison partielle + paiement partiel → solde → commissions → audit.
(Prévoir une capture d'écran ou une courte vidéo en secours si le réseau ou l'appareil fait défaut.)

## Diapositive 10 — Haute disponibilité & exploitation

- Docker Compose : SQL Server 2022 + MongoDB replica set (3 nœuds) + Redis maître/réplica + 3 Sentinelles.
- API sans état, scalable horizontalement.
- Sauvegardes : SQL complète + journal ; `mongodump` ; Redis reconstructible ; procédure de reprise documentée.

## Diapositive 11 — Tests & résultats

- 22 tests d'intégration automatisés (couverture : auth, RBAC, catalogue, stock, commandes, paiements, commissions, audit, sync).
- Scénario de démonstration mobile (15 points de contrôle).
- Build APK release validé (signature, manifeste) ; Compose validé statiquement.

## Diapositive 12 — Limites & perspectives

- Limites : écritures hors-ligne non mises en file ; APK debug + HTTP LAN ; pas de passerelle de paiement ; Compose non exécuté localement (démon Docker arrêté).
- Perspectives : `expo-secure-store` + HTTPS, file d'attente offline (WatermelonDB/SQLite), notifications push, paiement en ligne, EAS Build/Play Store, tableau de bord web complémentaire.

## Questions fréquentes du jury

- *Pourquoi trois bases ?* → Voir diapositive 6 : intégrité forte d'un côté, contenus souples et télémétrie de l'autre, performance/coordination en mémoire ; dégradation fail-open.
- *Que se passe-t-il si Redis tombe ?* → L'API continue (cache contourné, verrous SQL seuls, classement SQL) ; seuls les jetons révoqués redeviennent valides jusqu'à expiration.
- *Comment empêchez-vous la survente ?* → Transaction SQL `SERIALIZABLE` + `UPDLOCK` + `UPDATE … WHERE stock >= @qty` ; test automatisé.
- *Comment un client devient-il distributeur ?* → Impossible : seul un admin crée les comptes distributeur/admin ; l'inscription publique crée uniquement des clients.
- *L'application fonctionne-t-elle sans réseau ?* → En lecture sur le dernier instantané synchronisé ; les écritures nécessitent le réseau et échouent proprement.
- *Quels moyens de paiement ?* → Espèces uniquement (encaissement partiel ou total enregistré par le distributeur). La carte bancaire est affichée « Bientôt » et désactivée ; l'API la refuse (comme virement et chèque) tant que la passerelle n'est pas intégrée.
