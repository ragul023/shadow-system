import { safeEqual } from '../utils/crypto.js';
import { AppError } from '../utils/http.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function verifyCsrf(req, _res, next) {
  if (!MUTATING_METHODS.has(req.method)) return next();

  // Credential endpoints run before a session exists.
  if (!req.auth) return next();

  const headerToken = req.get('x-csrf-token') || '';
  if (!headerToken || !safeEqual(headerToken, req.auth.csrfToken)) {
    return next(new AppError(403, 'CSRF_INVALID', 'Invalid or missing CSRF token.'));
  }
  return next();
}
