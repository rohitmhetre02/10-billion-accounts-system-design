import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';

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

async function post(path, headers = {}, body) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers,
    ...(body === undefined ? {} : { body }),
  });
}

test('configured frontend Origin can submit registration and login requests to validation', async () => {
  const registration = await post('/api/v1/auth/register', {
    Origin: allowedOrigin,
    'Content-Type': 'application/json',
  }, '{}');
  const login = await post('/api/v1/auth/login', {
    Origin: allowedOrigin,
    'Content-Type': 'application/json',
  }, '{}');

  // These requests reach body validation, which proves the trusted Origin was
  // accepted; neither request reaches the database with an empty body.
  assert.equal(registration.status, 400);
  assert.equal(login.status, 400);
});

test('untrusted browser Origin is rejected for registration, login, and logout', async () => {
  for (const path of [
    '/api/v1/auth/register',
    '/api/v1/auth/login',
    '/api/v1/auth/logout',
  ]) {
    const response = await post(path, {
      Origin: 'https://untrusted.example',
      'Content-Type': 'application/json',
    }, '{}');
    const body = await response.json();
    assert.equal(response.status, 403, path);
    assert.equal(body.error.code, 'ORIGIN_NOT_ALLOWED', path);
  }
});

test('cross-site browser fetch metadata is rejected even without an Origin header', async () => {
  const response = await post('/api/v1/auth/logout', {
    'Sec-Fetch-Site': 'cross-site',
  });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'ORIGIN_NOT_ALLOWED');
});
