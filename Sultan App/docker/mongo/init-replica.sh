#!/bin/bash
# =====================================================================
#  Sultan Tea — Initialisation du replica set MongoDB (rs0)
#  Exécuté une seule fois par le service « mongo-init ».
#    1. rs.initiate() avec les 3 nœuds (mongo1 prioritaire)
#    2. Attente de l'élection du PRIMARY
#    3. Création de l'utilisateur applicatif « sultan_app »
#       (rôle readWrite limité à la base sultan_tea)
# =====================================================================
set -euo pipefail

ROOT_USER="${MONGO_ROOT_USER:-sultan_root}"
ROOT_PASSWORD="${MONGO_ROOT_PASSWORD:-SultanRoot_Dev_2026!}"
APP_USER="${MONGO_APP_USER:-sultan_app}"
APP_PASSWORD="${MONGO_APP_PASSWORD:-SultanMongo_Dev_2026!}"

root_shell() {
  mongosh --host mongo1 --port 27017 \
    -u "$ROOT_USER" -p "$ROOT_PASSWORD" --authenticationDatabase admin \
    --quiet "$@"
}

echo "[mongo-init] Attente de mongo1…"
for attempt in $(seq 1 30); do
  if root_shell --eval 'db.adminCommand({ ping: 1 }).ok' >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

echo "[mongo-init] Initialisation du replica set rs0 (mongo1, mongo2, mongo3)…"
root_shell --eval '
  try {
    const status = rs.status();
    print("[mongo-init] Replica set déjà initialisé : " + status.set);
  } catch (error) {
    const config = {
      _id: "rs0",
      members: [
        { _id: 0, host: "mongo1:27017", priority: 2 },
        { _id: 1, host: "mongo2:27017", priority: 1 },
        { _id: 2, host: "mongo3:27017", priority: 1 },
      ],
    };
    printjson(rs.initiate(config));
  }
'

echo "[mongo-init] Attente de l'élection du PRIMARY…"
for attempt in $(seq 1 45); do
  if root_shell --eval 'db.hello().isWritablePrimary' 2>/dev/null | grep -q true; then
    break
  fi
  sleep 2
done

echo "[mongo-init] Création de l'utilisateur applicatif à moindres privilèges…"
cat > /tmp/create-app-user.js <<EOF
const appDb = db.getSiblingDB("sultan_tea");
if (appDb.getUser("${APP_USER}")) {
  print("[mongo-init] Utilisateur ${APP_USER} déjà présent.");
} else {
  appDb.createUser({
    user: "${APP_USER}",
    pwd: "${APP_PASSWORD}",
    roles: [{ role: "readWrite", db: "sultan_tea" }],
  });
  print("[mongo-init] Utilisateur ${APP_USER} créé (readWrite sur sultan_tea).");
}
EOF
mongosh --host mongo1 --port 27017 \
  -u "$ROOT_USER" -p "$ROOT_PASSWORD" --authenticationDatabase admin \
  --quiet /tmp/create-app-user.js

echo "[mongo-init] État du replica set :"
root_shell --eval 'rs.status().members.map(m => m.name + " -> " + m.stateStr).join("\n")'
echo "[mongo-init] Terminé."
