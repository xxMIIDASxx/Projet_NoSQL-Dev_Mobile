# 04 — Déploiement, haute disponibilité & APK Android

## 1. Trois modes d'exécution

| Mode | Bases | Usage |
|------|-------|-------|
| **Local Windows** (utilisé pour la démo) | SQL Server LocalDB / SQLEXPRESS + MongoDB local + Redis local | Développement, tests, build APK |
| **Docker Compose** (`docker/docker-compose.yml`) | SQL Server 2022 + MongoDB 3 nœuds + Redis maître/réplica + 3 Sentinelles | Environnement intégré reproductible, démonstration de la topologie HA |
| **Production** | SQL Server (cluster/AlwaysOn ou instance sauvegardée), MongoDB replica set géré, Redis Sentinel, API derrière HTTPS | Exploitation réelle |

## 2. Docker Compose — topologie

```
                    ┌──────────────────────────────┐
   hôte :1433 ────► │ sqlserver (2022)              │
                    │   └─ sqlserver-init (one-shot)│  schéma 12 tables + login sultan_api
                    └──────────────────────────────┘

   hôte :27017 ───► ┌──────────┐   ┌──────────┐   ┌──────────┐
                    │ mongo1   │◄─►│ mongo2   │◄─►│ mongo3   │   replica set rs0
                    │ PRIORITY │   │ PRIORITY │   │ PRIORITY │   keyFile interne
                    └────┬─────┘   └──────────┘   └──────────┘
                         │ mongo-init (one-shot) : rs.initiate + utilisateur sultan_app
                         └─ clé générée par mongo-key-init (volume mongo-keyfile)

   hôte :6379  ───► redis-master ◄─── réplication ─── redis-replica ◄── hôte :6380
                         ▲   ▲   ▲
                         │   │   │  surveillance (quorum 2)
                 sentinel-1 sentinel-2 sentinel-3   (hôte :26379 :26380 :26381)
```

| Service | Image | Rôle | Healthcheck |
|---------|-------|------|-------------|
| `sqlserver` | `mcr.microsoft.com/mssql/server:2022-latest` | SGBD relationnel | `sqlcmd SELECT 1` |
| `sqlserver-init` | idem | Applique `01_schema.sql` puis `02_security.sql` | `service_completed_successfully` |
| `mongo-key-init` | `mongo:7.0` | Génère la clé interne du replica set (droits 400, uid 999) | terminé |
| `mongo1/2/3` | `mongo:7.0` | Replica set `rs0` (1 primaire + 2 secondaires) | ping mongosh sur mongo1 |
| `mongo-init` | `mongo:7.0` | `rs.initiate`, attente du primaire, création de `sultan_app` | terminé |
| `redis-master` | `redis:7.4-alpine` | Cache/verrous/leaderboard, AOF `everysec`, ACL `sultan_api` | `redis-cli ping` |
| `redis-replica` | `redis:7.4-alpine` | Réplica temps réel du maître | `role:slave` |
| `sentinel-1/2/3` | `redis:7.4-alpine` | Surveillance et bascule automatique (quorum 2) | — |

### Démarrage

```powershell
cd "Sultan App\docker"
Copy-Item .env.example .env      # adapter les secrets
docker compose --env-file .env up -d
docker compose ps
```

> **Docker Desktop doit être démarré.** La configuration a été validée statiquement (`docker compose config --quiet`) ; l'exécution complète n'a pas pu être lancée dans l'environnement de développement (démon Docker arrêté).

### Brancher l'API sur les bases Docker

```powershell
cd "Sultan App\backend"
Copy-Item .env.docker.example .env.docker
$env:ENV_FILE = ".env.docker"
npm run db:setup          # (optionnel) recrée le schéma avec le compte admin
npm run db:seed           # données de démonstration
npm start                 # API sur http://localhost:4000/api
```

`ENV_FILE` permet de conserver `.env` (LocalDB) et `.env.docker` côte à côte. En mode Compose, MongoDB attend un replica set : l'URI de `.env.docker.example` cible `localhost:27017,27018,27019` ; si seuls les ports 27017/6379 sont publiés, utiliser `MONGO_URI=mongodb://sultan_app:...@localhost:27017/sultan_tea?replicaSet=rs0&authSource=sultan_tea` (le pilote découvre les autres membres via le replica set). Pour publier tous les nœuds, ajouter `ports: ["27018:27017"]` à `mongo2` et `["27019:27017"]` à `mongo3`.

> Remarque : `mongod` annonce les hôtes `mongo1/mongo2/mongo3` aux clients. Depuis l'hôte Windows, l'URI ci-dessus fonctionne pour la découverte initiale via `localhost:27017` mais les opérations suivantes peuvent tenter de joindre `mongo1:27017`. Pour un backend exécuté sur l'hôte, le plus simple est de pointer vers un MongoDB local, ou d'ajouter les hôtes `mongo1/mongo2/mongo3` dans `C:\Windows\System32\drivers\etc\hosts` (→ `127.0.0.1`). En production, l'API tourne dans le même réseau que le replica set.

### Bascule Redis (Sentinel)

- Si le maître tombe, les Sentinelles (quorum 2) promeuvent le réplica après `down-after-milliseconds` (5 s).
- L'API configurée avec `REDIS_SENTINELS` + `REDIS_MASTER_NAME=sultan-master` (et `REDIS_USER`/`REDIS_PASSWORD`) est redirigée automatiquement par ioredis.
- En cas d'indisponibilité totale de Redis, l'API continue de fonctionner (cache contourné, verrous SQL seuls, classement calculé en SQL) : c'est la stratégie **fail-open** assumée.

## 3. Haute disponibilité & reprise après sinistre

| Composant | Mécanisme | RTO / RPO indicatifs |
|-----------|-----------|----------------------|
| API Node.js | Sans état → N instances derrière reverse proxy (HTTPS) ; `GET /api/health/live` pour la sonde de vivacité | < 1 min / 0 |
| SQL Server | Sauvegardes complètes + journal ; en production AlwaysOn (1 primaire + 1 secondaire synchrone) ou instance veillée | 15–30 min / ≤ 15 min |
| MongoDB | Replica set 3 nœuds : bascule automatique du primaire ; `mongodump` quotidien | < 1 min / 0 (réplication) ; ≤ 24 h (dump) |
| Redis | Réplica + Sentinel : bascule < 15 s ; données reconstructibles depuis SQL | < 15 s / quelques secondes (AOF) |
| Mobile | Instantané hors-ligne par rôle ; les écritures échouent proprement et sont à ressaisir | — |

### Procédure de reprise

1. **SQL Server** : restaurer la dernière sauvegarde complète puis les journaux ; vérifier `DBCC CHECKDB`.
2. **MongoDB** : si le replica set est perdu, restaurer `mongorestore` sur un nouveau primaire puis réinitialiser les membres ; sinon laisser l'élection se faire.
3. **Redis** : vider le cache (`FLUSHDB` côté `sultan:*`) si nécessaire ; il se reconstruit à la première lecture ; les révélations JWT en cours sont perdues (les jetons restent valides jusqu'à expiration, acceptable en secours).
4. **API** : redémarrer les instances ; `GET /api/health` doit montrer `sqlServer.ok = true`.
5. **Contrôles** : le script `npm run db:reconcile` réconcilie les fiches MongoDB orphelines.

## 4. Sécurité de production (rappel)

- `NODE_ENV=production` : l'API refuse de démarrer sans `JWT_SECRET` ≥ 32 caractères, `SQL_PASSWORD`, `MONGO_URI`, `REDIS_PASSWORD`/Sentinelles.
- Terminaison TLS au niveau du reverse proxy ; ne jamais exposer SQL Server / MongoDB / Redis sur Internet.
- Remplacer le keystore de debug de l'APK par un keystore de release dédié et activer HTTPS (`usesCleartextTraffic` désactivé).
- Remplacer l'URL serveur par défaut du bundle (`EXPO_PUBLIC_API_URL`) par le domaine de production.

## 5. Générer l'APK Android

### Prérequis (poste Windows)

- Node.js 20+, JDK 17 (`JAVA_HOME`), Android SDK (`ANDROID_HOME` ou `mobile/android/local.properties`), NDK/CMake installés via le SDK Manager.
- **Chemin court, sans espaces** : le build C++ (CMake/ninja) échoue si le projet est dans un dossier contenant un espace (`Sultan App`) ou si les chemins dépassent 260 caractères. Copier `mobile` vers un chemin court, par exemple `C:\s\mobile`, puis travailler dans `C:\s\mobile\android`. Le poste de build livré utilise `C:\s\mobile`.
- **Ninja ≥ 1.12** : le `ninja.exe` 1.10.2 livré avec le SDK CMake 3.22.1 ne gère pas les chemins longs (> 260 car.) ; il a été remplacé dans `%LOCALAPPDATA%\Android\Sdk\cmake\3.22.1\bin\` par `ninja.exe` 1.12.1 (l'original est conservé sous `ninja.1.10.2.bak`). Avec un SDK récent (CMake 3.30+), ninja 1.12+ est déjà inclus.

### Build local (celui livré)

```powershell
# Copier le dossier mobile vers un chemin court (sans espaces, < 20 caractères)
robocopy "C:\Users\owais\Documents\Project DevMobile_NoSQL\Sultan App\mobile" C:\s\mobile /E
$env:EXPO_PUBLIC_API_URL = "http://192.168.137.1:4000/api"             # IP du PC vue par le téléphone (partage de connexion Windows)
$env:ANDROID_HOME = "C:\Users\owais\AppData\Local\Android\Sdk"
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot\"
cd C:\s\mobile\android
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
```

- L'APK est généré dans `C:\s\mobile\android\app\build\outputs\apk\release\app-release.apk`, puis copié vers `Sultan App\dist\SultanTea.apk` (45 Mo, minSdk 24 / Android 7.0+, targetSdk 36, ABIs `arm64-v8a` + `armeabi-v7a`).
- `createBundleReleaseJsAndAssets` embarque le bundle Hermes (`assets/index.android.bundle`) ; on peut vérifier l'URL par défaut avec `aapt2`/unzip (chaîne `http://192.168.137.1:4000/api`).
- `EXPO_PUBLIC_API_URL` est **intégré au bundle JS** au moment du build ; l'utilisateur peut néanmoins la remplacer dans l'application (écran de connexion → « Serveur »).
- L'APK de démonstration est signé avec le keystore de debug (`android/app/debug.keystore`), ce qui suffit pour l'installation manuelle (sources inconnues) mais pas pour le Play Store.

### Build cloud EAS (option)

```powershell
cd "Sultan App\mobile"
npx eas-cli@latest build --platform android --profile preview
```

`eas.json` définit un profil `preview` qui produit un APK.

### Installer et connecter l'APK

1. PC et téléphone sur le **même réseau** : partage de connexion Windows du PC (SSID `OWAIS-LOQ`, IP `192.168.137.1`, configuration livrée dans l'APK) ou même Wi-Fi (IP du PC via `ipconfig`). Le Wi-Fi du PC peut rester désactivé : le partage de connexion crée l'interface `192.168.137.1`.
2. Le PC exécute l'API : `cd Sultan App\backend ; npm start` → écoute sur `0.0.0.0:4000`.
3. Autoriser le port 4000 en entrée (pare-feu Windows, session administrateur) :
   ```powershell
   New-NetFirewallRule -DisplayName "Sultan Tea API 4000" -Direction Inbound -Protocol TCP -LocalPort 4000 -Action Allow -Profile Private
   ```
4. Copier `Sultan App\dist\SultanTea.apk` sur le téléphone (câble USB, Google Drive, WhatsApp Web…), ouvrir le fichier et autoriser l'installation de sources inconnues.
5. Ouvrir **Sultan Tea** ; si le serveur n'est pas joignable, toucher **« Configurer l'adresse du serveur »** sur l'écran de connexion, saisir `http://<IP_LAN_DU_PC>:4000/api`, toucher **Tester** puis **Enregistrer**.
6. Se connecter avec un compte de démonstration (voir README).
