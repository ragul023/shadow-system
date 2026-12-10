import { query } from '../config/database.js';
import { sha256 } from '../utils/crypto.js';
import { AppError } from '../utils/http.js';

export const SESSION_COOKIE_NAME = 'shadow_session';

export async function requireAuth(req, _res, next) {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
    }

    const tokenHash = sha256(rawToken);
    const { rows } = await query(
      `SELECT
         s.id AS session_id,
         s.csrf_token,
         s.expires_at,
         u.id AS user_id,
         u.email,
         u.is_owner,
         u.is_active
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
       LIMIT 1`,
      [tokenHash]
    );

    const session = rows[0];
    if (!session || !session.is_active) {
      throw new AppError(401, 'SESSION_INVALID', 'Session expired or revoked.');
    }

    req.auth = {
      sessionId: session.session_id,
      csrfToken: session.csrf_token,
      userId: session.user_id,
      email: session.email,
      isOwner: session.is_owner,
    };
    next();
  } catch (err) {
    next(err);
  }
}
