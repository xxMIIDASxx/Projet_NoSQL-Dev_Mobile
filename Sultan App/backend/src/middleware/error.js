import { AppError } from '../utils/errors.js';
import { config } from '../config.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: { code: 'ROUTE_NOT_FOUND', message: `Route inconnue : ${req.method} ${req.originalUrl}` },
  });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, _next) {
  if (res.headersSent) return;

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Une erreur interne est survenue.';
  let details;

  if (error instanceof AppError) {
    status = error.status;
    code = error.code;
    message = error.message;
    details = error.details;
  } else if (error?.name === 'ZodError') {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Données invalides';
    details = error.issues;
  } else if (error?.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Corps JSON invalide';
  } else if (error?.number === 2627 || error?.number === 2601) {
    status = 409;
    code = 'DUPLICATE_ENTRY';
    message = 'Cette ressource existe déjà (valeur unique en doublon).';
  } else if (error?.number === 547) {
    status = 409;
    code = 'FOREIGN_KEY_VIOLATION';
    message = 'Opération impossible : la ressource est référencée ou liée à des données existantes.';
  } else if (error?.code === 'ETIMEDOUT' || error?.code === 'ECONNCLOSED') {
    status = 503;
    code = 'DATABASE_UNAVAILABLE';
    message = 'Base de données momentanément indisponible.';
  }

  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, error);
  }

  const payload = { error: { code, message } };
  if (details !== undefined) payload.error.details = details;
  if (config.env !== 'production' && status >= 500) payload.error.debug = error?.message;
  res.status(status).json(payload);
}
