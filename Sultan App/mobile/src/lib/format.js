/** Formatage des montants, dates et libellés métier (fr-MA). */

const MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function formatNumber(value, decimals = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return (0).toFixed(decimals).replace('.', ',');
  const fixed = Math.abs(n).toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  return `${n < 0 ? '-' : ''}${grouped}${decPart ? `,${decPart}` : ''}`;
}

export function formatMoney(value, { decimals = 2, suffix = true } = {}) {
  const text = formatNumber(value, decimals);
  return suffix ? `${text} DH` : text;
}

export function formatMoneyCompact(value) {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1000000) return `${formatNumber(n / 1000000, 1)} M DH`;
  if (Math.abs(n) >= 100000) return `${formatNumber(n / 1000, 0)} k DH`;
  return formatMoney(n, { decimals: Math.abs(n) >= 10000 ? 0 : 2 });
}

export function parseDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const pad2 = (n) => String(n).padStart(2, '0');

export function formatDate(value, { time = false, short = false } = {}) {
  const d = parseDate(value);
  if (!d) return '—';
  const date = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
  if (!time) return short ? `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}` : date;
  return `${date} · ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatDateLong(value, { time = false } = {}) {
  const d = parseDate(value);
  if (!d) return '—';
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  return time ? `${base} à ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : base;
}

export function formatTimeAgo(value) {
  const d = parseDate(value);
  if (!d) return '';
  const diff = Date.now() - d.getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "à l'instant";
  if (mins < 60) return `il y a ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `il y a ${days} j`;
  return formatDate(value);
}

/** Mois courant au format AAAA-MM. */
export function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function shiftMonth(month, delta) {
  const [y, m] = String(month).split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function monthLabel(month, { withYear = true } = {}) {
  if (!month || month === 'all') return 'Depuis le lancement';
  const [y, m] = String(month).split('-').map(Number);
  if (!y || !m) return String(month);
  const name = MONTHS[m - 1] || month;
  return withYear ? `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}` : name;
}

export function monthLabelShort(month) {
  if (!month) return '';
  const [y, m] = String(month).split('-').map(Number);
  return `${MONTHS_SHORT[m - 1] || m} ${String(y).slice(2)}`;
}

/** Les 12 derniers mois (du plus récent au plus ancien), utile pour les sélecteurs. */
export function lastMonths(count = 12) {
  const base = currentMonth();
  return Array.from({ length: count }, (_, i) => shiftMonth(base, -i));
}

export const ORDER_STATUSES = ['EN_ATTENTE', 'EN_LIVRAISON', 'LIVREE', 'ANNULEE'];

export const ORDER_STATUS = {
  EN_ATTENTE: { label: 'En attente', tone: 'warn', icon: 'time-outline', hex: '#A96500', bg: '#FCEFD7' },
  EN_LIVRAISON: { label: 'En livraison', tone: 'info', icon: 'bicycle-outline', hex: '#2B5F8A', bg: '#E6F0F8' },
  LIVREE: { label: 'Livrée', tone: 'success', icon: 'checkmark-done-outline', hex: '#1F7A4D', bg: '#E2F2E9' },
  ANNULEE: { label: 'Annulée', tone: 'danger', icon: 'close-circle-outline', hex: '#B3261E', bg: '#FBE5E2' },
};

export const PAYMENT_STATUS = {
  NON_APPLICABLE: { label: 'À encaisser à la livraison', tone: 'muted', hex: '#8E7F76', bg: '#F1ECE6' },
  IMPAYE: { label: 'Impayé', tone: 'danger', hex: '#B3261E', bg: '#FBE5E2' },
  PARTIEL: { label: 'Paiement partiel', tone: 'warn', hex: '#A96500', bg: '#FCEFD7' },
  PAYE: { label: 'Payé', tone: 'success', hex: '#1F7A4D', bg: '#E2F2E9' },
};

// Seul l'encaissement en espèces est disponible. La carte bancaire est annoncée
// « Bientôt » et reste désactivée tant que le paiement en ligne n'est pas activé.
export const PAYMENT_MODES = [
  { value: 'ESPECES', label: 'Espèces', icon: 'cash-outline' },
  { value: 'CARTE', label: 'Carte bancaire', icon: 'card-outline', disabled: true, soonLabel: 'Bientôt' },
];

// Libellés de secours pour d'éventuels règlements historiques (anciens modes retirés).
const LEGACY_PAYMENT_LABELS = { VIREMENT: 'Virement', CHEQUE: 'Chèque' };

export function paymentModeLabel(mode) {
  return (
    PAYMENT_MODES.find((m) => m.value === mode)?.label || LEGACY_PAYMENT_LABELS[mode] || mode || '-'
  );
}

export const ROLES = {
  CLIENT: { label: 'Client', tone: 'info', icon: 'storefront-outline' },
  DISTRIBUTEUR: { label: 'Distributeur', tone: 'gold', icon: 'bicycle-outline' },
  ADMIN: { label: 'Administrateur', tone: 'burgundy', icon: 'shield-checkmark-outline' },
};

export const TOURNEE_STATUS = {
  DISPONIBLE: { label: 'Disponible', tone: 'success' },
  EN_TOURNEE: { label: 'En tournée', tone: 'info' },
  INDISPONIBLE: { label: 'Indisponible', tone: 'muted' },
};

export const FAMILLES = [
  'Green Tea', 'Infusions', 'Iced Tea', 'Black Tea', 'Packs & Extras',
  'Thé Vert', 'Thé à la Menthe', 'Thé Noir', 'Coffrets',
];

export const FAMILLE_META = {
  'Thé Vert': { icon: 'leaf-outline', color: '#1F6B4A', bg: '#E4F1EA' },
  'Thé à la Menthe': { icon: 'flower-outline', color: '#16705B', bg: '#E0F2EC' },
  'Thé Noir': { icon: 'cafe-outline', color: '#5A3A2E', bg: '#F0E6E0' },
  Infusions: { icon: 'rose-outline', color: '#9B2C4A', bg: '#F8E4EA' },
  Coffrets: { icon: 'gift-outline', color: '#8A6A1E', bg: '#F7ECD2' },
  'Green Tea': { icon: 'leaf-outline', color: '#1F6B4A', bg: '#E4F1EA' },
  'Iced Tea': { icon: 'snow-outline', color: '#28778A', bg: '#E1F2F5' },
  'Black Tea': { icon: 'cafe-outline', color: '#5A3A2E', bg: '#F0E6E0' },
  'Packs & Extras': { icon: 'bag-outline', color: '#8A6A1E', bg: '#F7ECD2' },
};

export const AUDIT_ACTIONS = [
  'CONNEXION', 'DECONNEXION', 'CLIENT_INSCRIT', 'PROFIL_MODIFIE',
  'COMMANDE_CREEE', 'COMMANDE_PRISE_EN_CHARGE', 'COMMANDE_AFFECTEE', 'COMMANDE_LIVREE', 'COMMANDE_ANNULEE',
  'REGLEMENT_AJOUTE', 'TRANSFERT_STOCK', 'PRODUIT_CREE', 'PRODUIT_MODIFIE', 'PRODUIT_DESACTIVE', 'AVIS_AJOUTE',
  'GRILLE_COMMISSIONS_MODIFIEE', 'DISTRIBUTEUR_CREE', 'DISTRIBUTEUR_MODIFIE', 'ADMIN_CREE',
  'COMPTE_SUSPENDU', 'COMPTE_REACTIVE', 'ZONE_CREEE', 'ZONE_MODIFIEE', 'SECTEUR_CREE', 'SECTEUR_MODIFIE',
];

export function initials(name = '') {
  const parts = String(name || '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function clampPercent(value) {
  const n = Number(value) || 0;
  return Math.max(0, Math.min(100, n));
}

export function pluralize(count, singular, plural = `${singular}s`) {
  const n = Math.abs(Number(count) || 0);
  return `${formatNumber(n, 0)} ${n > 1 ? plural : singular}`;
}

/** Transforme une saisie utilisateur "12,5" ou "12.5" en nombre. */
export function num(value) {
  if (value === null || value === undefined) return NaN;
  const text = String(value).trim().replace(',', '.');
  if (text === '') return NaN;
  return Number(text);
}

/** Découpe une liste séparée par des virgules / retours à la ligne. */
export function splitList(value) {
  return String(value || '')
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Construit une query string en ignorant les valeurs vides. */
export function queryString(params = {}) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!entries.length) return '';
  return `?${entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`;
}

/** Options prêtes pour le composant Select (12 derniers mois). */
export function monthOptions(count = 12) {
  return lastMonths(count).map((m) => ({ value: m, label: monthLabel(m), sublabel: m }));
}

/** Retire accents / majuscules pour une recherche locale tolérante. */
export function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
