import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp, isAllowedOrigin } from '../../src/app.js';

function startTestServer() {
  const app = createApp();
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('API health, private auth guard, and removal of OAuth endpoints', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
  assert.equal(health.ok, true);
  assert.equal(health.system, 'SHADOW_SYSTEM');

  const cfg = await fetch(`${baseUrl}/api/auth/config`).then((r) => r.json());
  assert.equal(cfg.ok, true);
  assert.equal(cfg.data.registrationOpen, false);
  assert.equal('googleEnabled' in cfg.data, false);

  const unauth = await fetch(`${baseUrl}/api/hunter`);
  assert.equal(unauth.status, 401);
  const unauthJson = await unauth.json();
  assert.equal(unauthJson.error.code, 'UNAUTHENTICATED');

  const removedGoogleRoute = await fetch(`${baseUrl}/api/auth/google`);
  assert.equal(removedGoogleRoute.status, 404);

  const invalidLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'hunter@example.com', password: 'short' }),
  });
  assert.equal(invalidLogin.status, 400);

  const notFound = await fetch(`${baseUrl}/api/nonexistent-route`);
  assert.equal(notFound.status, 404);
});

test('LAN CORS policy allows private Wi-Fi origins and blocks unknown public origins', () => {
  assert.equal(isAllowedOrigin('http://localhost:5173'), true);
  assert.equal(isAllowedOrigin('http://192.168.1.42:5173'), true);
  assert.equal(isAllowedOrigin('http://10.0.0.15:5173'), true);
  assert.equal(isAllowedOrigin('https://jinwoo-rose.vercel.app'), true);
  assert.equal(isAllowedOrigin('https://evil-domain.example.com'), false);
});
