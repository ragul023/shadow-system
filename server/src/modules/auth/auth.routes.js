import express from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth, SESSION_COOKIE_NAME } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { authLimiter } from '../../middleware/rateLimiter.js';
import { validateBody } from '../../middleware/validate.js';
import { recordAuditLog } from '../../services/auditService.js';
import { generateRandomToken, sha256 } from '../../utils/crypto.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';

const router = express.Router();
const dummyPasswordHash = hashPassword('shadow-system-invalid-password');

const credentialsSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(12).max(128),
});

function cookieOptions(maxAgeMs) {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
    maxAge: maxAgeMs,
  };
}

async function createSessionForUser(client, user, req) {
  const rawToken = generateRandomToken(32);
  const tokenHash = sha256(rawToken);
  const csrfToken = generateRandomToken(24);
  const ttlMs = env.sessionTtlHours * 3600 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);

  await client.query(
    `INSERT INTO user_sessions (user_id, token_hash, csrf_token, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      user.id,
      tokenHash,
      csrfToken,
      req.get('user-agent') || '',
      req.ip || null,
      expiresAt,
    ]
  );
  await client.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);
  return { rawToken, csrfToken, ttlMs };
}

function issueSession(res, user, sess, status = 200) {
  res.cookie(SESSION_COOKIE_NAME, sess.rawToken, cookieOptions(sess.ttlMs));
  return (status === 201 ? created : ok)(res, {
    authenticated: true,
    csrfToken: sess.csrfToken,
    user: { id: user.id, email: user.email, isOwner: user.is_owner },
  });
}

router.post(
  '/login',
  authLimiter,
  validateBody(credentialsSchema),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (dbClient) => {
      const { rows } = await dbClient.query(
        'SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1 FOR UPDATE',
        [req.body.email.trim().toLowerCase()]
      );
      const user = rows[0];
      const passwordHash = user?.password_hash || (await dummyPasswordHash);
      const passwordMatches = await verifyPassword(req.body.password, passwordHash);
      if (!user?.is_active || !user.password_hash || !passwordMatches) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
      }

      const sess = await createSessionForUser(dbClient, user, req);
      await recordAuditLog(dbClient, {
        userId: user.id,
        action: 'AUTH_PASSWORD_LOGIN',
        entityType: 'user',
        entityId: user.id,
        ipAddress: req.ip,
      });
      return { user, sess };
    });

    return issueSession(res, result.user, result.sess);
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT u.id, u.email, u.is_owner, u.password_hash IS NOT NULL AS has_password, u.created_at,
              up.display_name, up.avatar_url, up.timezone, up.daily_available_minutes, up.onboarding_completed,
              hp.hunter_name, hp.level, hp.evolution_stage, hr.code AS rank_code, hr.name AS rank_name
       FROM users u
       JOIN user_profiles up ON up.user_id = u.id
       JOIN hunter_profiles hp ON hp.user_id = u.id
       LEFT JOIN hunter_ranks hr ON hr.id = hp.current_rank_id
       WHERE u.id = $1`,
      [req.auth.userId]
    );
    return ok(res, {
      user: rows[0],
      csrfToken: req.auth.csrfToken,
    });
  })
);

router.get('/csrf', requireAuth, (req, res) => {
  return ok(res, { csrfToken: req.auth.csrfToken });
});

router.post(
  '/logout',
  requireAuth,
  verifyCsrf,
  asyncHandler(async (req, res) => {
    await query('UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1', [
      req.auth.sessionId,
    ]);
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return ok(res, { loggedOut: true });
  })
);

export default router;
