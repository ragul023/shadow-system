import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    ok: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found.`,
    },
  });
}

export function errorHandler(err, req, res, _next) {
  const status = err.statusCode || 500;
  const code = err.code || (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');

  if (status >= 500) {
    console.error('[ERROR]', {
      path: req.originalUrl,
      method: req.method,
      message: err.message,
      stack: env.isProd ? undefined : err.stack,
    });
  }

  res.status(status).json({
    ok: false,
    error: {
      code,
      message:
        status >= 500 && env.isProd
          ? 'An unexpected System error occurred.'
          : err.message || 'Request failed.',
      details: err.details || undefined,
    },
  });
}
