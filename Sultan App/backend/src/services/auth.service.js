import bcrypt from 'bcryptjs';
import { getRequest, sql, withTransaction } from '../db/sql.js';
import { signAccessToken } from '../middleware/auth.js';
import { AppError, conflict, forbidden, unauthorized } from '../utils/errors.js';
import { mapClient, mapDistributeur, mapSecteur, mapUtilisateur } from '../utils/mappers.js';
import { writeAudit } from './audit.service.js';
import { revokeToken } from './cache.service.js';

const BCRYPT_ROUNDS = 12;

function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

/** Récupère l'utilisateur et son profil métier selon son rôle. */
export async function getUserProfile(userId) {
  const result = await getRequest().input('id', sql.Int, Number(userId)).query(
    `SELECT id, email, role, nom_complet, telephone, actif, zone_id, date_creation, derniere_connexion
     FROM dbo.utilisateur WHERE id = @id`,
  );
  const base = mapUtilisateur(result.recordset[0]);
  if (!base) throw unauthorized('Compte introuvable');

  if (base.role === 'CLIENT') {
    const clientResult = await getRequest().input('uid', sql.Int, base.id).query(
      `SELECT cl.id, cl.user_id, cl.nom_commerce, cl.adresse, cl.secteur_id, cl.plafond_credit,
              s.libelle AS secteur_libelle, s.ville, z.nom AS zone_nom
       FROM dbo.client cl
       LEFT JOIN dbo.secteur s ON s.sct_id = cl.secteur_id
       LEFT JOIN dbo.zone z ON z.id = s.zone_id
       WHERE cl.user_id = @uid`,
    );
    return { ...base, client: clientResult.recordset[0] ? mapClient(clientResult.recordset[0]) : null };
  }

  if (base.role === 'DISTRIBUTEUR') {
    const distResult = await getRequest().input('uid', sql.Int, base.id).query(
      `SELECT vdrid, user_id, nom, prenom, telephone, matricule_vehicule, objectif_mensuel,
              plafond_credit, statut_tournee, cree_par_admin_id, date_creation
       FROM dbo.distributeur WHERE user_id = @uid`,
    );
    const distributeur = distResult.recordset[0] ? mapDistributeur(distResult.recordset[0]) : null;
    let secteurs = [];
    if (distributeur) {
      const sectResult = await getRequest()
        .input('vdrid', sql.NVarChar(30), distributeur.vdrid)
        .query(
          `SELECT s.sct_id, s.libelle, s.ville, s.zone_id, z.nom AS zone_nom, ds.ordre_passage
           FROM dbo.dist_sect ds
           JOIN dbo.secteur s ON s.sct_id = ds.sct_id
           JOIN dbo.zone z ON z.id = s.zone_id
           WHERE ds.vdrid = @vdrid ORDER BY ds.ordre_passage, s.libelle`,
        );
      secteurs = sectResult.recordset.map((row) => ({
        ...mapSecteur(row),
        ordrePassage: row.ordre_passage,
      }));
    }
    return { ...base, distributeur, secteurs };
  }

  return { ...base, client: null, distributeur: null, secteurs: [] };
}

/** Inscription libre : le rôle CLIENT est TOUJOURS forcé côté serveur. */
export async function registerClient(payload, req) {
  const email = normalizeEmail(payload.email);
  const nomComplet = payload.nomComplet.trim();
  const nomCommerce = (payload.nomCommerce || nomComplet).trim();
  const passwordHash = await bcrypt.hash(payload.password, BCRYPT_ROUNDS);
  let secteur = null;

  if (payload.secteurId) {
    const secteurResult = await getRequest()
      .input('sid', sql.Int, payload.secteurId)
      .query('SELECT sct_id, zone_id FROM dbo.secteur WHERE sct_id = @sid');
    secteur = secteurResult.recordset[0];
    if (!secteur) throw new AppError(400, 'SECTEUR_INVALIDE', 'Secteur de livraison inconnu.');
  }

  let created;
  try {
    created = await withTransaction(async (transaction) => {
      const userResult = await new sql.Request(transaction)
        .input('email', sql.NVarChar(190), email)
        .input('hash', sql.NVarChar(255), passwordHash)
        .input('nomComplet', sql.NVarChar(160), nomComplet)
        .input('telephone', sql.NVarChar(30), payload.telephone?.trim() || null)
        .input('zoneId', sql.Int, secteur?.zone_id ?? null)
        .input('role', sql.NVarChar(20), 'CLIENT')
        .query(
          `INSERT INTO dbo.utilisateur (email, mot_de_passe_hash, nom_complet, telephone, role, zone_id)
           OUTPUT INSERTED.id
           VALUES (@email, @hash, @nomComplet, @telephone, @role, @zoneId)`,
        );
      const userId = userResult.recordset[0].id;
      const clientResult = await new sql.Request(transaction)
        .input('userId', sql.Int, userId)
        .input('nomCommerce', sql.NVarChar(160), nomCommerce)
        .input('adresse', sql.NVarChar(255), payload.adresse?.trim() || null)
        .input('secteurId', sql.Int, secteur?.sct_id ?? null)
        .query(
          `INSERT INTO dbo.client (user_id, nom_commerce, adresse, secteur_id)
           OUTPUT INSERTED.id
           VALUES (@userId, @nomCommerce, @adresse, @secteurId)`,
        );
      return { userId, clientId: clientResult.recordset[0].id };
    });
  } catch (error) {
    if (error?.number === 2627 || error?.number === 2601) {
      throw conflict('EMAIL_EXISTANT', 'Un compte existe déjà avec cette adresse email.');
    }
    throw error;
  }

  const user = await getUserProfile(created.userId);
  const { token, jti, expiresAt } = signAccessToken(user);
  await writeAudit({
    req,
    action: 'CLIENT_INSCRIT',
    acteur: { id: user.id, email: user.email, role: user.role },
    cible: { type: 'client', id: created.clientId },
    details: { email, roleForce: 'CLIENT' },
  });
  return { token, expiresAt, jti, user };
}

export async function login(payload, req) {
  const email = normalizeEmail(payload.email);
  const result = await getRequest()
    .input('email', sql.NVarChar(190), email)
    .query(
      `SELECT id, email, role, nom_complet, mot_de_passe_hash, telephone, actif, zone_id
       FROM dbo.utilisateur WHERE email = @email`,
    );
  const row = result.recordset[0];
  if (!row) throw unauthorized('Email ou mot de passe incorrect.');
  const valid = await bcrypt.compare(payload.password, row.mot_de_passe_hash);
  if (!valid) throw unauthorized('Email ou mot de passe incorrect.');
  if (!row.actif) throw forbidden('Compte suspendu. Contactez un administrateur.');

  await getRequest()
    .input('id', sql.Int, row.id)
    .query('UPDATE dbo.utilisateur SET derniere_connexion = SYSUTCDATETIME() WHERE id = @id');

  const user = await getUserProfile(row.id);
  const { token, jti, expiresAt } = signAccessToken(user);
  await writeAudit({
    req,
    action: 'CONNEXION',
    acteur: { id: user.id, email: user.email, role: user.role },
    cible: { type: 'utilisateur', id: user.id },
  });
  return { token, expiresAt, jti, user };
}

export async function logout(req) {
  const jti = req.auth?.jti;
  const exp = req.auth?.exp;
  const revoked = await revokeToken(jti, exp);
  await writeAudit({
    req,
    action: 'DECONNEXION',
    cible: { type: 'session', id: jti },
    details: { revocationRedis: revoked },
  });
  return { revoked };
}

/** Mise à jour du profil : champs autorisés uniquement. */
export async function updateProfile(userId, payload, req) {
  const current = await getUserProfile(userId);
  const nomComplet = payload.nomComplet !== undefined ? payload.nomComplet.trim() : current.nomComplet;
  const telephone = payload.telephone !== undefined ? payload.telephone.trim() || null : current.telephone;

  let client = current.client;
  let secteurId = client?.secteurId ?? null;
  let zoneId = current.zoneId ?? null;

  if (current.role === 'CLIENT' && payload.secteurId !== undefined) {
    if (payload.secteurId === null) {
      secteurId = null;
    } else {
      const secteurResult = await getRequest()
        .input('sid', sql.Int, Number(payload.secteurId))
        .query('SELECT sct_id, zone_id FROM dbo.secteur WHERE sct_id = @sid');
      if (!secteurResult.recordset[0]) throw new AppError(400, 'SECTEUR_INVALIDE', 'Secteur de livraison inconnu.');
      secteurId = secteurResult.recordset[0].sct_id;
      zoneId = secteurResult.recordset[0].zone_id;
    }
  }

  await getRequest()
    .input('id', sql.Int, userId)
    .input('nomComplet', sql.NVarChar(160), nomComplet)
    .input('telephone', sql.NVarChar(30), telephone)
    .input('zoneId', sql.Int, zoneId)
    .query(
      `UPDATE dbo.utilisateur SET nom_complet = @nomComplet, telephone = @telephone, zone_id = @zoneId WHERE id = @id`,
    );

  if (current.role === 'CLIENT' && current.client) {
    const nomCommerce =
      payload.nomCommerce !== undefined ? payload.nomCommerce.trim() : current.client.nomCommerce;
    const adresse = payload.adresse !== undefined ? payload.adresse.trim() || null : current.client.adresse;
    await getRequest()
      .input('clientId', sql.Int, current.client.id)
      .input('nomCommerce', sql.NVarChar(160), nomCommerce)
      .input('adresse', sql.NVarChar(255), adresse)
      .input('secteurId', sql.Int, secteurId)
      .query(
        `UPDATE dbo.client SET nom_commerce = @nomCommerce, adresse = @adresse, secteur_id = @secteurId
         WHERE id = @clientId`,
      );
  }

  if (current.role === 'DISTRIBUTEUR' && current.distributeur) {
    const prenom = payload.prenom !== undefined ? payload.prenom.trim() : current.distributeur.prenom;
    const nom = payload.nom !== undefined ? payload.nom.trim() : current.distributeur.nom;
    await getRequest()
      .input('vdrid', sql.NVarChar(30), current.distributeur.vdrid)
      .input('nom', sql.NVarChar(100), nom)
      .input('prenom', sql.NVarChar(100), prenom)
      .input('telephone', sql.NVarChar(30), telephone)
      .query('UPDATE dbo.distributeur SET nom = @nom, prenom = @prenom, telephone = @telephone WHERE vdrid = @vdrid');
  }

  await writeAudit({
    req,
    action: 'PROFIL_MODIFIE',
    cible: { type: 'utilisateur', id: userId },
    details: { champs: Object.keys(payload) },
  });
  return getUserProfile(userId);
}
