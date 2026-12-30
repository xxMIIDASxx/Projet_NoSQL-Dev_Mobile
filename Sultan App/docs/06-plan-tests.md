# 06 — Plan de tests & résultats

## 1. Tests automatisés (backend)

Commande :

```powershell
cd "Sultan App\backend"
npm test        # node --test tests/*.test.js
```

- **22 tests d'intégration** exécutés contre SQL Server + MongoDB + Redis réels (base de test initialisée à partir du schéma).
- Les tests créent des données (articles, commandes, règlements, commissions) : relancer `npm run db:setup -- --drop` puis `npm run db:seed` après un `npm test` pour retrouver le jeu de démonstration.

### Couverture fonctionnelle

| Domaine | Scénarios vérifiés |
|---------|--------------------|
| Santé & sécurité | `/api/health` (3 services), Helmet/CORS, 401 sans jeton, 403 mauvais rôle, validation 400 avec `details`, limitation de débit |
| Authentification | Inscription client uniquement, email en doublon (409), mot de passe fort exigé, connexion, `/auth/me`, mise à jour du profil, logout + **révocation JWT** (401), compte suspendu rejeté immédiatement |
| Catalogue | 48 produits officiels avec photo (`imageUrl`), 4 ruptures, 5 familles, cache Redis (HIT au 2e appel), recherche accentuée/insensible (`menthe`, `the vert`) via tags français, filtre famille, fiche produit + avis (MongoDB), création/modification/archivage article (admin), prix TTC/TVA, impossibilité pour un client de créer un article |
| Commandes | Création (décrément du stock entrepôt), **stock insuffisant** (409 sans survente), lignes invalides, historique client, détail protégé par propriété, annulation (restitution du stock), annulation impossible une fois livrée |
| Affectation & stock | Création distributeur (secteurs), transfert entrepôt → véhicule, stock insuffisant entrepôt, affectation d'une commande EN_ATTENTE (stock chargé sur le véhicule), contrôle des rôles |
| Livraison & paiements | Prise en charge d'une commande du secteur, livraison totale, **livraison partielle** (quantités), paiement partiel puis encaissement du solde **en espèces**, montant > montant livré refusé, **`CARTE`, `CHEQUE` et `VIREMENT` refusés (400)**, règlements tous en `ESPECES`, commission calculée sur les unités livrées |
| Commissions & pilotage | Grille de commissions par distributeur (`PUT`), synthèse mensuelle, classement Redis et repli SQL, tableau de bord admin (KPI, séries, stock faible) |
| Zones & secteurs | Création/modification zone et secteur, options d'inscription client |
| Traçabilité & synchro | Journal d'audit MongoDB après actions sensibles, `sync/bootstrap` par rôle + `sync_logs`, `regions`/admin non autorisés aux clients |
| Réconciliation | `db:reconcile` : suppression des fiches MongoDB orphelines |

### Résultat attendu

```
# tests 22
# pass 22
# fail 0
```

## 2. Tests manuels de l'application mobile (APK)

| # | Scénario | Résultat attendu |
|---|----------|------------------|
| M1 | Installation de l'APK sur Android (sources inconnues) | Icône Sultan Tea, lancement sans crash, écran de connexion aux couleurs de la marque |
| M2 | Connexion avec une mauvaise URL serveur | Message d'erreur explicite ; bouton « Serveur » pour corriger l'adresse LAN |
| M3 | Connexion client / distributeur / admin | Chaque rôle ouvre son espace à onglets (client, livreur ou admin) avec le même thème crème/papier, le même en-tête marque et la même barre d'onglets |
| M4 | Inscription client | Création du compte, secteur obligatoire ou facultatif selon paramétrage, connexion automatique |
| M5 | Catalogue client | 48 produits avec photos officielles, filtres par famille (`Green Tea`, `Infusions`, `Iced Tea`, `Packs & Extras`, `Black Tea`), recherche, badge « Indisponible » sur les 4 ruptures, fiche produit, ajout au panier, badge panier |
| M6 | Commande client | Reçu numérique immédiat, visible dans Commandes, statut « En attente » |
| M7 | Affectation admin | La commande passe « En livraison » ; le stock du distributeur augmente |
| M8 | Livraison partielle + paiement partiel (espèces) | Statut « Livrée », paiement « Partiel », reste dû correct, commission partielle ; le mode **Carte bancaire** est grisé avec le badge « **Bientôt** » et ne peut pas être sélectionné |
| M9 | Encaissement du solde en espèces | Paiement « Payé », règlements `ESPECES` listés côté client et admin ; l'écran admin Règlements affiche « Bientôt » pour la carte et ne filtre que les modes actifs |
| M10 | Transfert de stock admin | Stock entrepôt décrémenté, stock véhicule incrémenté, mouvement visible |
| M11 | Création distributeur / admin / suspension | Compte suspendu ne peut plus se connecter (jeton révoqué) |
| M12 | Catalogue admin (prix, fiche, archivage) | Produit archivé masqué côté client, historique conservé |
| M13 | Zones & secteurs | Création, compteurs clients/distributeurs mis à jour |
| M14 | Mode avion | Bandeau « Instantané hors-ligne » ; les listes affichent les dernières données synchronisées ; les écritures échouent avec un message clair |
| M15 | Déconnexion | Retour à l'écran de connexion ; jeton révoqué côté serveur |
| M16 | Barre d'onglets et barre de navigation système | Sur Android avec barre de navigation (3 boutons ou gestes), la barre d'onglets (Catalogue, Panier, Commandes, Profil / onglets admin / onglets livreur) remonte au-dessus de la barre système, libellés entièrement visibles, fond papier prolongé jusqu'au bord ; sans barre système, hauteur habituelle de 64 dp |
| M17 | Barre « Configurer l'adresse du serveur » et clavier | Sur l'écran de connexion, toucher un champ (email, mot de passe ou URL de l'API) : la barre ancrée en bas remonte au-dessus du clavier, reste entièrement visible et utilisable (champ URL, bouton Tester et enregistrer) ; elle redescend à la fermeture du clavier ; le formulaire reste accessible au-dessus d'elle |
| M18 | Thème de l'espace livreur | Connexion `youssef@sultantea.ma` : onglets Tournée, Commandes, Stock, Secteurs, Profil sur fond crème avec cartes papier et en-tête marque, identiques au client et à l'admin ; l'onglet Tournée affiche CA du mois vs objectif, rang, KPI (à livrer, à prendre, commissions, stock embarqué), actions rapides et dernières livraisons ; aucun écran livreur sur fond blanc |
| M19 | Surveillance de l'adresse API dans la fenêtre du `.bat` | Double-cliquer `start-sultan-tea.bat` : la fenêtre affiche l'adresse API active pour le téléphone (hotspot, Wi-Fi, Ethernet), l'adresse intégrée dans l'APK et un avertissement si celle-ci n'est plus active ; couper/activer le partage de connexion ou changer de Wi-Fi pendant que la fenêtre reste ouverte : dès que l'IP du PC change, une ligne horodatée « Adresse de l API modifiee ! » suivie de l'ancienne et de la nouvelle adresse s'affiche automatiquement ; `Entrée` arrête les services |
| M20 | Fermeture de la fenêtre du `.bat` | Que Redis, l'API et/ou le frontend aient été démarrés par le `.bat` ou déjà actifs avant son lancement (dans ce cas le lanceur les redémarre à l'ouverture), fermer la fenêtre (croix, `Entrée` ou `Ctrl+C`) : les ports 4000, 6379 et 8081 sont libérés et aucun processus `redis-server`, `node src/server.js` ou Expo du projet ne reste actif |

> Les tests M1–M20 sont à exécuter sur un appareil Android physique (ou un émulateur) avec l'API accessible sur le LAN. L'environnement de développement ne disposait ni de démon Docker actif, ni d'appareil/AVD connecté : le Compose a été validé statiquement et l'APK a été compilé et contrôlé (signature, bundle, manifeste) sans installation sur appareil.

## 3. Vérifications de build & static analysis

| Vérification | Commande | Statut |
|--------------|----------|--------|
| Bundle JS Android (Metro/Hermes) | `npx expo export --platform android --output-dir dist-check` | ✅ bundle généré |
| Build Gradle release | `gradlew.bat assembleRelease` (chemin sans espaces via `subst`) | ✅ APK généré |
| Signature & manifeste APK | `apksigner verify --print-certs`, `aapt2 dump badging` | ✅ `dist/SultanTea.apk` (29/12/2026 10:44, 47 463 171 octets / 45,3 Mo, SHA-256 `889AE8E1977E6D5EE63DD09457A2FE1330856E14A2B5F81253ED4DD1734DDE17`) : `ma.sultantea.mobile` v1.0.0, minSdk 24, targetSdk 36, signature V2 valide, `usesCleartextTraffic=true`, `INTERNET`, ABIs `arm64-v8a` + `armeabi-v7a` ; bundle Hermes avec URL API par défaut `http://192.168.137.1:4000/api` (partage de connexion Windows), correctif barre d'onglets (inset bas), barre serveur clavier (`keyboardDidShow`) et onglets livreur (`CourierHome`, `CourierProfile`, `distributor/overview`) |
| Configuration Docker Compose | `docker compose --env-file .env.example config --quiet` | ✅ valide |
| Tests d'intégration | `npm test` | ✅ 22/22 |

## 4. Limites connues

- **Pas de file d'attente d'écritures hors-ligne** : le mode hors-ligne est en lecture (cache d'instantané) ; les actions d'écriture nécessitent le réseau.
- **APK signé en debug** (keystore de développement) et **HTTP en clair** : acceptable pour une démonstration LAN, à durcir pour la production (keystore de release, HTTPS).
- **Compose non exécuté** dans l'environnement de développement (démon Docker arrêté) : validation statique uniquement.
- **Pas d'appareil Android connecté** lors de la livraison : installation à faire par l'utilisateur (procédure dans le README).
- Paiements : encaissement **en espèces uniquement** (partiel ou total) sans passerelle bancaire réelle ; la **carte bancaire** est affichée « **Bientôt** » et désactivée dans l'application, et refusée par l'API (`CARTE`, `CHEQUE`, `VIREMENT` → 400).
