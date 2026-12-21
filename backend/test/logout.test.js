import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { authCookieOptions } from '../src/services/jwt.service.js';

const allowedOrigin = new URL(env.FRONTEND_URL).origin;
let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function logout(headers = {}) {
  const response = await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: 'POST',
    headers,
  });
  return { response, body: await response.json() };
}

test('logout clears the auth cookie using its original path and security scope', async () => {
  const { response, body } = await logout({ Origin: allowedOrigin });
  const setCookie = response.headers.get('set-cookie') ?? '';
  assert.equal(response.status, 200);
  assert.deepEqual(body, { success: true, message: 'Signed out successfully' });
  assert.match(setCookie, /ac_session=/i);
  assert.match(setCookie, /Path=\/api\/v1/i);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Expires=Thu, 01 Jan 1970/i);
  assert.doesNotMatch(setCookie, /Domain=/i);
  if (env.NODE_ENV === 'production') assert.match(setCookie, /Secure/i);
  else assert.doesNotMatch(setCookie, /Secure/i);
});

test('logout is safe to repeat and does not require an existing cookie', async () => {
  const first = await logout({ Origin: allowedOrigin });
  const second = await logout({ Origin: allowedOrigin });
  assert.equal(first.response.status, 200);
  assert.equal(second.response.status, 200);
});

test('a no-Origin API client can use logout', async () => {
  const { response, body } = await logout();
  assert.equal(response.status, 200);
  assert.equal(body.success, true);
});

test('after logout, a session restoration request without the cleared cookie is unauthorized', async () => {
  const { response } = await logout({ Origin: allowedOrigin });
  assert.equal(response.status, 200);

  const sessionResponse = await fetch(`${baseUrl}/api/v1/auth/me`);
  assert.equal(sessionResponse.status, 401);
  assert.equal((await sessionResponse.json()).error.code, 'UNAUTHENTICATED');
});

test('production auth cookies retain Secure, HttpOnly, SameSite, and API path attributes', () => {
  assert.deepEqual(authCookieOptions('production'), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/api/v1',
  });
  assert.equal(Object.hasOwn(authCookieOptions('production'), 'domain'), false);
});

test('configured proxy hop count is explicitly applied to Express', () => {
  assert.equal(app.get('trust proxy'), env.TRUST_PROXY_HOPS);
});
