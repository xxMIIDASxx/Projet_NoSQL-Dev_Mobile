import { Platform } from 'react-native';
import { getItem, setItem, KEYS } from './storage';

/**
 * Client HTTP Sultan Tea.
 * - URL de base configurable (web / émulateur Android / appareil physique via IP LAN).
 * - Jeton JWT injecté automatiquement.
 * - Erreurs normalisées : ApiError { status, code, message, details, isNetwork }.
 */
const REQUEST_TIMEOUT_MS = 18000;

function defaultBaseUrl() {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return normalizeBaseUrl(fromEnv);
  if (Platform.OS === 'android') return 'http://10.0.2.2:4000/api';
  return 'http://localhost:4000/api';
}

export function normalizeBaseUrl(input) {
  let url = String(input || '').trim();
  if (!url) return defaultBaseUrl();
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  url = url.replace(/\/+$/, '');
  if (!/\/api$/i.test(url)) url = `${url}/api`;
  return url;
}

let baseUrl = defaultBaseUrl();
let authToken = null;
let unauthorizedHandler = null;
let initialized = false;

export async function initApi() {
  if (initialized) return baseUrl;
  const saved = await getItem(KEYS.apiBaseUrl);
  if (saved) baseUrl = normalizeBaseUrl(saved);
  initialized = true;
  return baseUrl;
}

export function getApiBaseUrl() {
  return baseUrl;
}

export async function setApiBaseUrl(url) {
  baseUrl = normalizeBaseUrl(url);
  initialized = true;
  await setItem(KEYS.apiBaseUrl, baseUrl);
  return baseUrl;
}

export function setAuthToken(token) {
  authToken = token || null;
}

export function onUnauthorized(handler) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(status, code, message, details, extras = {}) {
    super(message || 'Une erreur est survenue.');
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'UNKNOWN_ERROR';
    this.details = details;
    this.isNetwork = status === 0;
    this.isAbort = Boolean(extras.isAbort);
  }
}

export function errorMessage(error) {
  if (!error) return 'Une erreur inattendue est survenue.';
  if (error instanceof ApiError) {
    if (error.isNetwork) return 'Serveur injoignable. Vérifiez votre connexion et l’adresse du serveur.';
    if (Array.isArray(error.details) && error.details.length) {
      const lines = error.details
        .map((item) => (typeof item === 'string' ? item : item.message || item.champ))
        .filter(Boolean);
      if (lines.length) return `${error.message} : ${lines.join(' · ')}`;
    }
    return error.message;
  }
  return error.message || String(error);
}

async function request(path, { method = 'GET', body, timeout = REQUEST_TIMEOUT_MS, auth = true, headers = {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const finalHeaders = { Accept: 'application/json', 'X-Client-Platform': Platform.OS, ...headers };
  if (body !== undefined && body !== null) finalHeaders['Content-Type'] = 'application/json';
  if (auth && authToken) finalHeaders.Authorization = `Bearer ${authToken}`;

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: finalHeaders,
      body: body !== undefined && body !== null ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    const isAbort = error?.name === 'AbortError';
    throw new ApiError(
      0,
      isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      isAbort ? 'Le serveur met trop de temps à répondre.' : 'Impossible de joindre le serveur.',
      null,
      { isAbort },
    );
  }
  clearTimeout(timer);

  let payload = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const err = payload?.error || {};
    if (response.status === 401 && auth && authToken && typeof unauthorizedHandler === 'function') {
      unauthorizedHandler(err.code || 'UNAUTHENTICATED');
    }
    throw new ApiError(
      response.status,
      err.code || `HTTP_${response.status}`,
      err.message || `Erreur serveur (${response.status}).`,
      err.details ?? err.debug ?? null,
    );
  }

  return payload ?? {};
}

export const api = {
  get: (path, options) => request(path, { ...options, method: 'GET' }),
  post: (path, body, options) => request(path, { ...options, method: 'POST', body: body ?? {} }),
  put: (path, body, options) => request(path, { ...options, method: 'PUT', body: body ?? {} }),
  patch: (path, body, options) => request(path, { ...options, method: 'PATCH', body: body ?? {} }),
  del: (path, options) => request(path, { ...options, method: 'DELETE' }),
  request,
  /** Test de disponibilité (sans jeton) — renvoie { ok, data } sans lever d'exception. */
  async health(overrideUrl) {
    const target = overrideUrl ? `${normalizeBaseUrl(overrideUrl)}/health` : `${baseUrl}/health`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(target, { signal: controller.signal, headers: { Accept: 'application/json' } });
      const json = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, data: json?.data ?? null };
    } catch (error) {
      return { ok: false, status: 0, data: null, message: error?.message };
    } finally {
      clearTimeout(timer);
    }
  },
};

export default api;
