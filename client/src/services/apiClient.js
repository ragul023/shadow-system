import { loadLocalCache, saveLocalCache } from '../db/indexedDb.js';

let csrfToken = '';
let cacheScope = '';
const API_BASE = '';

export function setCsrfToken(token) {
  csrfToken = token || '';
}

export function getCsrfToken() {
  return csrfToken;
}

export function setApiCacheScope(userId) {
  cacheScope = userId ? String(userId) : '';
}

export class ApiError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const canUseCache = method === 'GET' && cacheScope && path !== '/auth/me' && path !== '/auth/csrf';
  const cacheKey = canUseCache ? `api:${cacheScope}:${path}` : null;
  const headers = new Headers(options.headers || {});
  const isFormData = options.body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (csrfToken && options.method && options.method !== 'GET') {
    headers.set('X-CSRF-Token', csrfToken);
  }

  let resp;
  try {
    resp = await fetch(`${API_BASE}/api${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (error) {
    if (cacheKey) {
      const cached = await loadLocalCache(cacheKey).catch(() => null);
      if (cached !== null) return cached;
    }
    throw error;
  }

  const json = await resp.json().catch(() => null);
  if (!resp.ok || !json?.ok) {
    if (cacheKey && resp.status >= 500) {
      const cached = await loadLocalCache(cacheKey).catch(() => null);
      if (cached !== null) return cached;
    }
    const errObj = json?.error || {};
    throw new ApiError(
      resp.status,
      errObj.code || 'API_ERROR',
      errObj.message || `Request failed (${resp.status})`,
      errObj.details
    );
  }
  if (cacheKey) {
    // Cache writes must not delay rendering a successful API response.
    void saveLocalCache(cacheKey, json.data).catch(() => {});
  }
  return json.data;
}

export const api = {
  get: (path) => request(path, { method: 'GET' }),
  post: (path, body) =>
    request(path, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
    }),
  patch: (path, body) =>
    request(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  delete: (path) => request(path, { method: 'DELETE' }),
};
