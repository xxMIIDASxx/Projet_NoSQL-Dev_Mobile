# Sultan Tea — Commandes exactes (Windows / PowerShell)

Toutes les commandes ci-dessous sont à exécuter dans **PowerShell**, depuis n'importe quel dossier (les chemins sont absolus).
Racine du projet : `C:\Users\owais\Documents\Project DevMobile_NoSQL\Sultan App` (notée `$root` dans certains blocs).

```powershell
$root = "C:\Users\owais\Documents\Project DevMobile_NoSQL\Sultan App"
```

---

## 1. Démarrer le projet

### 1.1 Tout démarrer en un clic (recommandé)

Double-cliquer sur **`Sultan App\start-sultan-tea.bat`**, ou en ligne de commande :

```powershell
& "C:\Users\owais\Documents\Project DevMobile_NoSQL\Sultan App\start-sultan-tea.bat"
```

Ce que fait le script :
- démarre **Redis** (port 6379) depuis `tools\redis-win` (s'il tourne déjà, il est redémarré sous le contrôle du lanceur) ;
- démarre l'**API** (`node src/server.js`, port 4000) (si le projet tourne déjà, elle est redémarrée sous le contrôle du lanceur) ;
- démarre le **frontend web Expo** (port 8081) (s'il tourne déjà, il est redémarré sous le contrôle du lanceur) ;
- vérifie `GET /api/health` et le frontend, puis affiche leurs adresses ;
- affiche l'**adresse API à utiliser sur le téléphone** (hotspot, Wi-Fi, Ethernet) et l'adresse intégrée dans l'APK livré, avec un avertissement si celle de l'APK n'est plus active ;
- **surveille le réseau tant que la fenêtre reste ouverte** : dès que l'IP du PC change (hotspot activé/coupé, changement de Wi-Fi…), la nouvelle adresse API s'affiche automatiquement dans la fenêtre du `.bat` avec l'heure, l'ancienne et la nouvelle adresse ;
- **arrête tous les services du projet à la fermeture de la fenêtre** (croix, `Entrée` ou `Ctrl+C`) : Redis, API backend et frontend web, y compris ceux qui tournaient déjà avant le lancement du `.bat` (les services du projet déjà actifs sont redémarrés par le lanceur pour être rattachés à sa fenêtre ; un service externe au projet sur le même port n'est pas arrêté).

Ouvrir le frontend sur **http://localhost:8081**. Les journaux sont écrits dans `Sultan App\logs\api.out.log`, `api.err.log`, `frontend.out.log`, `frontend.err.log`, `redis.out.log`, `redis.err.log`.

### 1.2 Vérifier que tout tourne

```powershell
# Santé de l'API (doit répondre HTTP 200, sqlServer/mongodb/redis à true)
curl.exe -s http://localhost:4000/api/health

# Santé depuis l'adresse du PC vue par le téléphone (partage de connexion Windows : 192.168.137.1,
# ou IP Wi-Fi/Ethernet du PC donnée par « ipconfig »)
curl.exe -s http://192.168.137.1:4000/api/health

# Ports en écoute (4000 = API, 6379 = Redis, 27017 = MongoDB, 1433 = SQL Server)
Get-NetTCPConnection -LocalPort 4000,6379,27017,1433 -State Listen -ErrorAction SilentlyContinue |
  Select-Object LocalPort, OwningProcess | Sort-Object LocalPort | Format-Table -AutoSize

# Voir les logs API
Get-Content "$root\logs\api.out.log" -Tail 20
Get-Content "$root\logs\api.err.log" -Tail 20
```

### 1.3 Démarrer manuellement (sans le .bat)

```powershell
# a) Redis portable (si le port 6379 n'écoute pas)
$rd = "$root\tools\redis-win"
New-Item -ItemType Directory -Force -Path "$root\logs" | Out-Null
Start-Process -FilePath "$rd\redis-server.exe" -ArgumentList "redis.windows.conf" -WorkingDirectory $rd -WindowStyle Hidden `
  -RedirectStandardOutput "$root\logs\redis.out.log" -RedirectStandardError "$root\logs\redis.err.log"
& "$rd\redis-cli.exe" ping          # -> PONG

# b) API backend (dans un terminal dédié, laisser ouvert)
Set-Location "$root\backend"
npm start                           # -> [api] Sultan Tea API — à l'écoute sur http://localhost:4000/api (development)
```

> SQL Server (LocalDB `(localdb)\MSSQLLocalDB`) et MongoDB (port 27017) sont des services Windows déjà démarrés sur ce poste.
> `npm start` échoue avec `EADDRINUSE` si l'API tourne déjà (lancée par le `.bat` ou en arrière-plan) : ce n'est pas une erreur, elle est déjà active.

### 1.4 Tout arrêter

```powershell
# API (port 4000)
Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }

# Redis (port 6379)
Get-NetTCPConnection -LocalPort 6379 -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }

# Processus Gradle/Kotlin résiduels éventuels (facultatif)
Get-Process java -ErrorAction SilentlyContinue | Stop-Process -Force
```

### 1.5 Réinitialiser les données de démonstration

À faire API arrêtée de préférence (ou l'API se reconnecte seule ensuite) :

```powershell
# Arrêter l'API
Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }

Set-Location "$root\backend"
npm run db:setup -- --drop          # supprime et recrée la base SultanTea (12 tables)
npm run db:seed                     # 4 zones, 8 secteurs, 9 comptes, 48 thés (photos officielles), 22 commandes, fiches, avis, audit, classements

# Redémarrer l'API (ou relancer start-sultan-tea.bat)
Start-Process -FilePath "node" -ArgumentList "src/server.js" -WorkingDirectory "$root\backend" -WindowStyle Hidden `
  -RedirectStandardOutput "$root\logs\api.out.log" -RedirectStandardError "$root\logs\api.err.log"
Start-Sleep -Seconds 6
curl.exe -s http://localhost:4000/api/health
```

> Le seed affiche parfois `Redis indisponible : classements non initialisés` : sans gravité, le classement retombe sur SQL et Redis se remplit aux premières livraisons. Vérifier que Redis tourne (§1.3 a) avant de seeder.

### 1.6 Tester l'API avec curl / PowerShell

```powershell
# Connexion client
$body = @{ email = 'client@sultantea.ma'; password = 'Demo@1234' } | ConvertTo-Json
$login = Invoke-RestMethod -Uri 'http://localhost:4000/api/auth/login' -Method Post -ContentType 'application/json' -Body $body
$token = $login.data.token
$login.data.user | Select-Object id, email, role, nomComplet

# Catalogue officiel (authentifié) : 48 produits, 5 familles, photos officielles (imageUrl)
$catalogue = Invoke-RestMethod -Uri 'http://localhost:4000/api/products' -Headers @{ Authorization = "Bearer $token" }
$catalogue.data.Count
$catalogue.data | Group-Object famille | Select-Object Name, Count
$catalogue.data | Select-Object -First 3 refThe, libelle, famille, prixUnitaire, stockEntrepot, disponible, imageUrl
```

> **Catalogue** : les 48 produits proviennent du fichier HTML fourni (`catalog\sultantea-catalogue.html`) ; chaque produit a sa **photo officielle Sultan Tea** embarquée dans l'APK (`mobile\assets\products\html\*.webp`) et son URL d'origine en base (`image_url` / `imageUrl`).
> **Paiements** : seul l'encaissement **en espèces** (`ESPECES`) est disponible (application + API). La **carte bancaire** est affichée « **Bientôt** » et désactivée ; l'API refuse `CARTE`, `VIREMENT` et `CHEQUE` (HTTP 400).

---

## 2. Comptes de démonstration (mot de passe : `Demo@1234`)

| Rôle | Email |
|---|---|
| Administrateur | `admin@sultantea.ma` (co-admin : `direction@sultantea.ma`) |
| Client | `client@sultantea.ma` (autres : `atelier@`, `riad@`, `comptoir@sultantea.ma`) |
| Distributeur | `youssef@sultantea.ma` (autres : `salma@`, `karim@sultantea.ma`) |

L'inscription publique crée uniquement des comptes **CLIENT**. Distributeurs et admins sont créés par un administrateur.

---

## 3. Installer et connecter l'APK Android

**APK prêt à l'emploi : `C:\Users\owais\Documents\Project DevMobile_NoSQL\Sultan App\dist\SultanTea.apk`**
(45 Mo · `ma.sultantea.mobile` v1.0.0 · Android 7.0+ · `arm64-v8a` + `armeabi-v7a` · signature V2 valide · URL API intégrée `http://192.168.137.1:4000/api` — partage de connexion Windows du PC, SSID `OWAIS-LOQ` ; modifiable dans l'app)

```powershell
# Vérifier l'APK
$apk = "$root\dist\SultanTea.apk"
Get-Item $apk | Select-Object FullName, Length, LastWriteTime
Get-FileHash $apk -Algorithm SHA256        # 889AE8E1977E6D5EE63DD09457A2FE1330856E14A2B5F81253ED4DD1734DDE17
& "C:\Users\owais\AppData\Local\Android\Sdk\build-tools\37.0.0\apksigner.bat" verify --verbose --print-certs $apk
& "C:\Users\owais\AppData\Local\Android\Sdk\build-tools\37.0.0\aapt2.exe" dump badging $apk |
  Select-String 'package:|sdkVersion|targetSdkVersion|native-code|usesCleartextTraffic'
```

### 3.1 Installation manuelle (sans câble)

1. Démarrer l'API sur le PC (§1.1 ou §1.3) ; PC et téléphone sur le **même réseau** : partage de connexion Windows du PC (SSID `OWAIS-LOQ`, IP PC `192.168.137.1`, configuration livrée dans l'APK) ou même Wi-Fi (IP du PC via `ipconfig`).
2. Copier `Sultan App\dist\SultanTea.apk` sur le téléphone (Google Drive, WhatsApp Web, câble USB…).
3. Sur le téléphone : ouvrir le fichier → autoriser **« Installer des applications inconnues »** → **Installer**.
4. Ouvrir **Sultan Tea**.
   - Si le serveur est injoignable : écran de connexion → **« Configurer l'adresse du serveur »** → saisir `http://<IP_DU_PC>:4000/api` → **Tester et enregistrer** (mémorisé sur l'appareil).
   - Tester d'abord dans le navigateur du téléphone : `http://192.168.137.1:4000/api/health`.

### 3.2 Installation par USB (adb)

```powershell
$adb = "C:\Users\owais\AppData\Local\Android\Sdk\platform-tools\adb.exe"
& $adb devices                            # vérifier que le téléphone est listé (débogage USB activé)
& $adb install -r "$root\dist\SultanTea.apk"
& $adb shell monkey -p ma.sultantea.mobile -c android.intent.category.LAUNCHER 1
```

### 3.3 Autoriser le port 4000 dans le pare-feu (PowerShell administrateur)

```powershell
New-NetFirewallRule -DisplayName "Sultan Tea API 4000" -Direction Inbound -Protocol TCP -LocalPort 4000 -Action Allow -Profile Private
```

> Sur ce poste, une règle existe déjà pour `node.exe` (profil Public, TCP). Le téléphone doit être sur le même réseau que le PC (partage de connexion Windows `OWAIS-LOQ` → `192.168.137.1`, ou même Wi-Fi/Ethernet), pas en 4G.

### 3.4 Trouver l'IP Wi-Fi du PC

```powershell
Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | ForEach-Object { "$($_.InterfaceAlias) : $($_.IPv4Address.IPAddress)" }
# ou
ipconfig | Select-String "IPv4"
```

---

## 4. Reconstruire l'APK Android (build local)

Prérequis : Node.js 20+, JDK 17, Android SDK (`C:\Users\owais\AppData\Local\Android\Sdk`, NDK 27 + CMake 3.22.1), Gradle via le wrapper du projet.
Le dossier `mobile` est copié dans un **chemin court sans espaces** (`C:\s\mobile`) car CMake/ninja échoue avec `Sultan App`.

```powershell
# 1) Copier le projet mobile vers un chemin court
$dst = "C:\s\mobile"
if (Test-Path "C:\s") { Remove-Item -Recurse -Force "C:\s" -ErrorAction SilentlyContinue }
robocopy "$root\mobile" $dst /E /MT:8 /NFL /NDL /NJH /NJS /NP /R:1 /W:1 | Out-Null
Remove-Item -Recurse -Force "$dst\dist-check","$dst\android\app\build","$dst\android\app\.cxx","$dst\android\build","$dst\android\.gradle" -ErrorAction SilentlyContinue

# 2) Variables d'environnement du build (l'URL API est intégrée au bundle JS)
$env:EXPO_PUBLIC_API_URL = "http://192.168.137.1:4000/api"   # <-- IP du PC vue par le téléphone (hotspot 192.168.137.1 ou Wi-Fi/Ethernet)
$env:ANDROID_HOME        = "C:\Users\owais\AppData\Local\Android\Sdk"
$env:ANDROID_SDK_ROOT    = $env:ANDROID_HOME
$env:JAVA_HOME           = "C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot\"

# 3) Compiler l'APK release (arm64 + arm32 ; ajouter x86,x86_64 pour émulateur)
Set-Location "$dst\android"
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a --console=plain
# -> BUILD SUCCESSFUL
# -> C:\s\mobile\android\app\build\outputs\apk\release\app-release.apk

# 4) Copier l'APK dans le projet
Copy-Item "$dst\android\app\build\outputs\apk\release\app-release.apk" "$root\dist\SultanTea.apk" -Force
Get-Item "$root\dist\SultanTea.apk" | Select-Object Length, LastWriteTime
```

Notes de build vérifiées sur ce poste :
- Le SDK contient `cmake\3.22.1\bin\ninja.exe` remplacé par **ninja 1.12.1** (l'original 1.10.2 est conservé en `ninja.1.10.2.bak`) : la version 1.10.2 échoue sur les chemins > 260 caractères.
- Durée indicative : ~15–20 min pour un build complet (4 ABIs), ~7 min en incrémental (2 ABIs).
- Pour vérifier le bundle JS sans Gradle :

```powershell
Set-Location "$root\mobile"
$env:EXPO_PUBLIC_API_URL = "http://192.168.137.1:4000/api"
npx expo export --platform android --output-dir "$env:TEMP\sultan-dist-check"
Remove-Item -Recurse -Force "$env:TEMP\sultan-dist-check" -ErrorAction SilentlyContinue
```

- Build cloud EAS (option) :

```powershell
Set-Location "$root\mobile"
npx eas-cli@latest build --platform android --profile preview
```

---

## 5. Tests automatisés

```powershell
Set-Location "$root\backend"
npm test        # node --test --test-concurrency=1 tests/*.test.js  -> 22/22
```

> Les tests écrivent dans la base de démonstration (comptes/articles/commandes `test.*`). Après un `npm test`, remettre les données de démo à zéro :

```powershell
Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
Set-Location "$root\backend"
npm run db:setup -- --drop
npm run db:seed
& "$root\start-sultan-tea.bat"
```

Autres scripts backend :

```powershell
Set-Location "$root\backend"
npm run catalog:build            # régénère catalogue-html.json + photos WebP locales + mapping mobile (depuis catalog\)
npm run catalog:import-html     # met à jour SQL Server + MongoDB depuis le HTML (options : --dry-run, --reset-stock, --refresh-photos)
npm run db:reconcile            # supprime les fiches MongoDB orphelines
```

> `catalog\sultantea-catalogue.html` (HTML source des 48 produits) et `catalog\sultantea-shopify-products.json` (flux officiel mis en cache : photos, prix, stocks) sont conservés dans le projet pour des builds reproductibles.
> Les photos sont mises en cache dans `mobile\assets\products\html\` et référencées par `mobile\src\lib\productArt.js` (généré par `catalog:build`, ne pas modifier à la main).

---

## 6. Docker Compose (SQL Server 2022 + MongoDB rs0 + Redis maître/réplica/Sentinelles)

Prérequis : **Docker Desktop démarré**.

```powershell
Set-Location "$root\docker"
Copy-Item .env.example .env -Force          # adapter les secrets dans .env si besoin

# Validation statique de la configuration
docker compose --env-file .env -f docker-compose.yml config --quiet

# Démarrer toute la pile
docker compose --env-file .env up -d

# État des conteneurs
docker compose --env-file .env ps

# Journaux d'initialisation
docker compose --env-file .env logs sqlserver-init mongo-init

# Ports : 1433 (SQL), 27017 (Mongo), 6379/6380 (Redis maître/réplica), 26379-26381 (Sentinelles)

# Arrêter / supprimer (les volumes persistent ; ajouter -v pour tout effacer)
docker compose --env-file .env down
docker compose --env-file .env down -v
```

Brancher l'API sur les bases Docker :

```powershell
Set-Location "$root\backend"
Copy-Item .env.docker.example .env.docker -Force
$env:ENV_FILE = ".env.docker"               # à définir dans le terminal qui lance l'API
npm run db:seed
npm start
```

> Docker n'a pas pu être exécuté sur ce poste (Docker Desktop arrêté) : seule la configuration `docker compose config` a été validée.
> Le seed crée le schéma applicatif via le conteneur `sqlserver-init` (script `database\sqlserver\01_schema.sql` + `docker\sqlserver\02_security.sql`). Détails de topologie et d'accès depuis l'hôte dans `docs\04-deploiement-ha.md`.

---

## 7. Dépannage rapide

| Problème | Cause probable | Commande / solution |
|---|---|---|
| `EADDRINUSE :::4000` | API déjà lancée | Rien à faire, ou §1.4 puis relancer |
| `/api/health` répond `503` ou `redis.ok=false` | Redis arrêté | §1.3 a) puis redémarrer l'API (§1.4 + §1.3 b)) |
| `Serveur injoignable` sur le téléphone | IP du PC changée / autre réseau / Wi-Fi du PC coupé / pare-feu | Connecter le téléphone au partage de connexion Windows du PC (`192.168.137.1`) ou au même Wi-Fi, vérifier l'IP (`§3.4`), puis **« Configurer l'adresse du serveur »** dans l'app (`http://<IP_DU_PC>:4000/api`) |
| Téléphone en 4G | Pas sur le même réseau | Activer le partage de connexion Windows du PC (IP `192.168.137.1`) ou connecter le téléphone au même Wi-Fi que le PC, puis renseigner l'IP du PC dans l'app |
| `npm run db:setup` échoue | Base utilisée par l'API | Arrêter l'API (§1.4) puis relancer |
| Build Gradle : `ninja: error: mkdir(...)` | Chemin > 260 car. ou avec espaces | Copier dans `C:\s\mobile` (§4) et vérifier ninja ≥ 1.12 |
| `adb` : `no devices/emulators found` | Débogage USB non activé / câble données | Activer les options développeur + débogage USB, accepter l'empreinte RSA |

---

## 8. Documentation

| Document | Contenu |
|---|---|
| `docs\01-architecture.md` | Architecture mobile/backend, navigation, flux, conventions |
| `docs\02-api.md` | Référence des endpoints, rôles, exemples |
| `docs\03-donnees-securite.md` | 12 tables SQL, collections MongoDB, clés Redis, sécurité, sauvegardes |
| `docs\04-deploiement-ha.md` | Docker Compose, haute disponibilité, reprise, build APK |
| `docs\05-scenario-demo.md` | Scénario de démonstration pas à pas (soutenance) |
| `docs\06-plan-tests.md` | Plan de tests, résultats, limites |
| `docs\07-presentation.md` | Trame de présentation et questions/réponses |
