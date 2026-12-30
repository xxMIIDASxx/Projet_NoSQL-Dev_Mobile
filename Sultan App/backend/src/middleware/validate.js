import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';

export function validate(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.params) req.params = schemas.params.parse(req.params);
      if (schemas.query) req.validQuery = schemas.query.parse(req.query);
      if (schemas.body) req.body = schemas.body.parse(req.body ?? {});
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const details = error.issues.map((issue) => ({
          champ: issue.path.join('.') || '(racine)',
          message: issue.message,
        }));
        return next(new AppError(400, 'VALIDATION_ERROR', 'Données invalides', details));
      }
      return next(error);
    }
  };
}
