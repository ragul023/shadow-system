import express from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { query, withTransaction } from '../../config/database.js';
import { bootstrapHunterAccount } from '../../db/bootstrapUser.js';
import { requireAuth, SESSION_COOKIE_NAME } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { authLimiter } from '../../middleware/rateLimiter.js';
import { validateBody } from '../../middleware/validate.js';
import { recordAuditLog } from '../../services/auditService.js';
import { generateRandomToken, safeEqual, sha256 } from '../../utils/crypto.js';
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

async function registerPasswordUser(client, { email, passwordHash, displayName, setupToken }) {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('shadow-user-registration'))");

  const normalizedEmail = email.trim().toLowerCase();
  const { rows: existingUsers } = await client.query(
    'SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1 FOR UPDATE',
    [normalizedEmail]
  );
  if (existingUsers[0]) {
    const existingUser = existingUsers[0];
    const isConfiguredOwner =
      existingUser.is_owner && (!env.ownerEmail || normalizedEmail === env.ownerEmail);
    if (isConfiguredOwner && !existingUser.password_hash) {
      if (!env.ownerSetupToken) {
        throw new AppError(
          503,
          'OWNER_SETUP_UNCONFIGURED',
          'Set OWNER_SETUP_TOKEN on the server before creating the owner password.'
        );
      }
      if (!safeEqual(setupToken, env.ownerSetupToken)) {
        throw new AppError(403, 'OWNER_SETUP_REQUIRED', 'The owner setup key is required.');
      }
      const { rows: updatedUsers } = await client.query(
        'UPDATE users SET password_hash = $2 WHERE id = $1 RETURNING *',
        [existingUser.id, passwordHash]
      );
      return { user: updatedUsers[0], migrated: true };
    }
    throw new AppError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.');
  }

  const { rows: countRows } = await client.query('SELECT COUNT(*)::int AS cnt FROM users');
  const existingUsersCount = countRows[0]?.cnt || 0;
  const requiresSetupToken =
    existingUsersCount === 0 || !env.registrationOpen || normalizedEmail === env.ownerEmail;
  if (requiresSetupToken && !env.ownerSetupToken) {
    throw new AppError(
      503,
      'OWNER_SETUP_UNCONFIGURED',
      'Set OWNER_SETUP_TOKEN on the server before creating the owner account.'
    );
  }
  if (requiresSetupToken && !safeEqual(setupToken, env.ownerSetupToken)) {
    throw new AppError(403, 'OWNER_SETUP_REQUIRED', 'The owner setup key is required.');
  }

  if (!env.registrationOpen) {
    if (env.ownerEmail && normalizedEmail !== env.ownerEmail) {
      throw new AppError(
        403,
        'PRIVATE_UNIVERSE',
        'Access denied. This Shadow System instance is private to its owner.'
      );
    }
    if (!env.ownerEmail && existingUsersCount > 0) {
      throw new AppError(403, 'REGISTRATION_CLOSED', 'Private registration is closed.');
    }
  }

  const isOwner = existingUsersCount === 0 || normalizedEmail === env.ownerEmail;
  const { rows: inserted } = await client.query(
    `INSERT INTO users (email, password_hash, is_owner)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [normalizedEmail, passwordHash, isOwner]
  );
  const user = inserted[0];
  await bootstrapHunterAccount(client, user, displayName);
  return { user, migrated: false };
}

function issueSession(res, user, sess, status = 200) {
  res.cookie(SESSION_COOKIE_NAME, sess.rawToken, cookieOptions(sess.ttlMs));
  return (status === 201 ? created : ok)(res, {
    authenticated: true,
    csrfToken: sess.csrfToken,
    user: { id: user.id, email: user.email, isOwner: user.is_owner },
  });
}

router.get('/config', (_req, res) => {
  return ok(res, { registrationOpen: env.registrationOpen });
});

router.post(
  '/register',
  authLimiter,
  validateBody(
    credentialsSchema.extend({
      displayName: z.string().trim().min(2).max(60),
      setupToken: z.string().max(256).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const passwordHash = await hashPassword(req.body.password);
    const result = await withTransaction(async (dbClient) => {
      const registration = await registerPasswordUser(dbClient, {
        email: req.body.email,
        passwordHash,
        displayName: req.body.displayName,
        setupToken: req.body.setupToken,
      });
      const sess = await createSessionForUser(dbClient, registration.user, req);
      await recordAuditLog(dbClient, {
        userId: registration.user.id,
        action: registration.migrated ? 'AUTH_PASSWORD_MIGRATED' : 'AUTH_PASSWORD_REGISTER',
        entityType: 'user',
        entityId: registration.user.id,
        ipAddress: req.ip,
      });
      return { user: registration.user, sess };
    });

    return issueSession(res, result.user, result.sess, 201);
  })
);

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

router.post(
  '/password',
  requireAuth,
  verifyCsrf,
  authLimiter,
  validateBody(
    z.object({
      currentPassword: z.string().min(1).max(128).optional(),
      password: z.string().min(12).max(128),
    })
  ),
  asyncHandler(async (req, res) => {
    const newPasswordHash = await hashPassword(req.body.password);
    await withTransaction(async (dbClient) => {
      const { rows } = await dbClient.query(
        'SELECT password_hash FROM users WHERE id = $1 FOR UPDATE',
        [req.auth.userId]
      );
      const currentHash = rows[0]?.password_hash;
      if (
        currentHash &&
        (!req.body.currentPassword ||
          !(await verifyPassword(req.body.currentPassword, currentHash)))
      ) {
        throw new AppError(401, 'CURRENT_PASSWORD_INVALID', 'Current password is incorrect.');
      }

      await dbClient.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
        req.auth.userId,
        newPasswordHash,
      ]);
      await dbClient.query(
        `UPDATE user_sessions SET revoked_at = NOW()
         WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL`,
        [req.auth.userId, req.auth.sessionId]
      );
      await recordAuditLog(dbClient, {
        userId: req.auth.userId,
        action: currentHash ? 'AUTH_PASSWORD_CHANGED' : 'AUTH_PASSWORD_SET',
        entityType: 'user',
        entityId: req.auth.userId,
        ipAddress: req.ip,
      });
    });
    return ok(res, { passwordUpdated: true });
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
