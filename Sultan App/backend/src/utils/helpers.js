/** Enveloppe un handler async pour Express 5. */
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const toIntOrNull = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? null : parsed;
};

export const toBool = (value) => value === true || value === 1 || value === '1' || value === 'true';

/**
 * Retourne les bornes UTC [début, fin[ d'un mois "YYYY-MM".
 * Sans paramètre : mois courant.
 */
export function monthRange(month) {
  const now = new Date();
  const match = /^(\d{4})-(\d{2})$/.exec(month || '');
  let year = now.getUTCFullYear();
  let monthIndex = now.getUTCMonth();
  if (match) {
    year = Number(match[1]);
    monthIndex = Number(match[2]) - 1;
  }
  const start = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0));
  const label = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  return { start, end, label };
}

export function currentMonthLabel(date = new Date()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatOrderNumber(id) {
  return `CMD-${String(id).padStart(6, '0')}`;
}

/** Nettoie récursivement les valeurs undefined (pour les réponses JSON). */
export function cleanObject(input) {
  if (Array.isArray(input)) return input.map(cleanObject);
  if (input && typeof input === 'object' && !(input instanceof Date)) {
    return Object.fromEntries(
      Object.entries(input)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => [key, cleanObject(value)]),
    );
  }
  return input;
}
