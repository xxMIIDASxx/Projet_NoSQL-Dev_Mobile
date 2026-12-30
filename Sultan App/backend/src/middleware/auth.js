import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config, redisKeys } from '../config.js';
import { getRequest, sql } from '../db/sql.js';
import { isRedisReady, getRedis } from '../db/redis.js';
import { unauthorized, forbidden } from '../utils/errors.js';
import { mapUtilisateur } from '../utils/mappers.js';

export function signAccessToken(user) {
  const jti = randomUUID();
  const token = jwt.sign(
    { sub: String(user.id), role: user.role, email: user.email, jti },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn, issuer: 'sultan-tea-api', audience: 'sultan-tea-mobile' },
  );
  const decoded = jwt.decode(token);
  return { token, jti, expiresAt: new Date(decoded.exp * 1000).toISOString() };
}

export function verifyAccessToken(token) {
  return jwt.verify(token, config.jwt.secret, {
    issuer: 'sultan-tea-api',
    audience: 'sultan-tea-mobile',
  });
}

/**
 * Authentification obligatoire : JWT valide + jeton non révoqué (Redis) + compte actif (SQL).
 * Le rôle est relu en base pour qu'une suspension soit immédiate.
 */
export async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw unauthorized('Jeton d’authentification manquant');

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (error) {
      if (error?.name === 'TokenExpiredError') throw unauthorized('Session expirée, veuillez vous reconnecter');
      throw unauthorized('Jeton d’authentification invalide');
    }

    // Liste de révocation distribuée dans Redis (logout, suspension).
    if (payload.jti && isRedisReady()) {
      const revoked = await getRedis().exists(redisKeys.revoked(payload.jti)).catch(() => 0);
      if (revoked === 1) throw unauthorized('Session révoquée, veuillez vous reconnecter');
    }

    const result = await getRequest()
      .input('id', sql.Int, Number(payload.sub))
      .query(
        `SELECT id, email, role, nom_complet, telephone, actif, zone_id, date_creation, derniere_connexion
         FROM dbo.utilisateur WHERE id = @id`,
      );
    const row = result.recordset[0];
    if (!row) throw unauthorized('Compte introuvable');
    if (!row.actif) throw forbidden('Compte suspendu. Contactez un administrateur.');

    const user = mapUtilisateur(row);
    // Le rôle de référence est celui de la base, pas seulement celui du JWT.
    if (payload.role !== user.role) {
      throw unauthorized('Vos habilitations ont changé, veuillez vous reconnecter');
    }

    req.user = user;
    req.auth = { jti: payload.jti, exp: payload.exp, token };
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(forbidden(`Accès réservé au rôle : ${roles.join(' / ')}`));
    }
    return next();
  };
}
