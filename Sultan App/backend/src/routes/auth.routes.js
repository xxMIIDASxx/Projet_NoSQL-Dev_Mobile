import { Router } from 'express';
import { z } from 'zod';
import { getRequest, sql } from '../db/sql.js';
import { asyncHandler } from '../utils/helpers.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  getUserProfile,
  login,
  logout,
  registerClient,
  updateProfile,
} from '../services/auth.service.js';

const router = Router();

const emailSchema = z.string().trim().email('Adresse email invalide').max(190).transform((v) => v.toLowerCase());
const passwordSchema = z
  .string()
  .min(8, 'Le mot de passe doit contenir au moins 8 caractères')
  .max(72, 'Le mot de passe ne doit pas dépasser 72 caractères');

const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  nomComplet: z.string().trim().min(2, 'Nom complet requis').max(160),
  telephone: z.string().trim().max(30).optional().or(z.literal('')),
  nomCommerce: z.string().trim().max(160).optional(),
  adresse: z.string().trim().max(255).optional(),
  secteurId: z.coerce.number().int().positive().nullable().optional(),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Mot de passe requis').max(72),
});

const updateProfileSchema = z.object({
  nomComplet: z.string().trim().min(2).max(160).optional(),
  telephone: z.string().trim().max(30).optional().or(z.literal('')),
  nomCommerce: z.string().trim().min(2).max(160).optional(),
  adresse: z.string().trim().max(255).optional().or(z.literal('')),
  secteurId: z.coerce.number().int().positive().nullable().optional(),
  nom: z.string().trim().min(1).max(100).optional(),
  prenom: z.string().trim().min(1).max(100).optional(),
});

/** Options publiques strictement nécessaires au formulaire d'inscription (zones + secteurs). */
router.get(
  '/registration-options',
  asyncHandler(async (_req, res) => {
    const [zones, secteurs] = await Promise.all([
      getRequest().query('SELECT id, nom FROM dbo.zone ORDER BY nom'),
      getRequest().query(
        `SELECT s.sct_id, s.libelle, s.ville, s.zone_id, z.nom AS zone_nom
         FROM dbo.secteur s JOIN dbo.zone z ON z.id = s.zone_id ORDER BY z.nom, s.libelle`,
      ),
    ]);
    res.json({
      data: {
        zones: zones.recordset.map((z) => ({ id: z.id, nom: z.nom })),
        secteurs: secteurs.recordset.map((s) => ({
          sctId: s.sct_id,
          libelle: s.libelle,
          ville: s.ville,
          zoneId: s.zone_id,
          zoneNom: s.zone_nom,
        })),
      },
    });
  }),
);

router.post(
  '/register',
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const result = await registerClient(req.body, req);
    res.status(201).json({
      data: { token: result.token, expiresAt: result.expiresAt, user: result.user },
      message: 'Compte client créé. Bienvenue chez Sultan Tea.',
    });
  }),
);

router.post(
  '/login',
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const result = await login(req.body, req);
    res.json({ data: { token: result.token, expiresAt: result.expiresAt, user: result.user } });
  }),
);

router.post(
  '/logout',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await logout(req);
    res.json({ data: result, message: 'Déconnexion effectuée.' });
  }),
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ data: await getUserProfile(req.user.id) });
  }),
);

router.patch(
  '/me',
  requireAuth,
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const profile = await updateProfile(req.user.id, req.body, req);
    res.json({ data: profile, message: 'Profil mis à jour.' });
  }),
);

export { router as authRouter };
