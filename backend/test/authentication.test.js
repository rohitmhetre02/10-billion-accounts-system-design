import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import express from 'express';
import { app } from '../src/app.js';
import { createCurrentAccountHandler } from '../src/controllers/currentAccount.controller.js';
import { createLoginHandler } from '../src/controllers/login.controller.js';
import { env } from '../src/config/env.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { requireAuthentication } from '../src/middleware/requireAuthentication.js';
import { prisma } from '../src/lib/prisma.js';
import { getAccountById, loginAccount } from '../src/services/authentication.service.js';
import { AUTH_COOKIE_NAME, JWT_AUDIENCE, JWT_ISSUER, issueAccessToken } from '../src/services/jwt.service.js';
import { validateLoginBody } from '../src/validators/login.validator.js';

const accountId = randomUUID();
const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
const username = `aclogin${suffix}`;
const email = `ac-login-${suffix}@example.invalid`;
const password = 'Login-Secure-123';
let server;
let baseUrl;

before(async () => {
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
  await prisma.account.create({
    data: {
      id: accountId,
      fullName: 'Temporary Login Verification',
      username,
      normalizedUsername: username,
      email,
      normalizedEmail: email,
      passwordHash,
    },
    select: { id: true },
  });
  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await prisma.account.deleteMany({ where: { id: accountId } });
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

async function postLogin(body) {
  const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { response, body: await response.json() };
}

function tokenFromCookie(response) {
  const setCookie = response.headers.get('set-cookie');
  assert.ok(setCookie);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Path=\/api\/v1/i);
  return setCookie.split(';', 1)[0].slice(`${AUTH_COOKIE_NAME}=`.length);
}

async function getCurrentAccount(token) {
  return fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Cookie: `${AUTH_COOKIE_NAME}=${token}` },
  });
}

test('valid username login returns public account and an HttpOnly JWT cookie', async () => {
  const { response, body } = await postLogin({ identifier: username, password });
  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.user.id, accountId);
  assert.equal(Object.hasOwn(body, 'token'), false);
  assert.equal(Object.hasOwn(body.user, 'passwordHash'), false);

  const token = tokenFromCookie(response);
  const claims = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
  assert.equal(claims.sub, accountId);
  assert.equal(typeof claims.jti, 'string');
});

test('valid email login works and normalizes the identifier', async () => {
  const { response, body } = await postLogin({ identifier: email.toUpperCase(), password });
  assert.equal(response.status, 200);
  assert.equal(body.user.email, email);
  assert.equal(body.user.id, accountId);
});

test('incorrect password returns generic HTTP 401', async () => {
  const result = await postLogin({ identifier: username, password: 'WrongPassword123' });
  assert.equal(result.response.status, 401);
  assert.equal(result.body.error.code, 'INVALID_CREDENTIALS');
  assert.equal(result.body.error.message, 'Invalid username/email or password.');
});

test('unknown username and unknown email return the same generic HTTP 401', async () => {
  const unknownUsername = await postLogin({ identifier: `acmissing${suffix}`, password });
  const unknownEmail = await postLogin({ identifier: `missing-${suffix}@example.invalid`, password });
  assert.equal(unknownUsername.response.status, 401);
  assert.equal(unknownEmail.response.status, 401);
  assert.equal(unknownUsername.body.error.code, unknownEmail.body.error.code);
  assert.equal(unknownUsername.body.error.message, unknownEmail.body.error.message);
});

test('missing identifier returns HTTP 400', async () => {
  const result = await postLogin({ password });
  assert.equal(result.response.status, 400);
  assert.equal(result.body.error.details[0].field, 'identifier');
});

test('missing password returns HTTP 400', async () => {
  const result = await postLogin({ identifier: username });
  assert.equal(result.response.status, 400);
  assert.equal(result.body.error.details[0].field, 'password');
});

test('invalid login data returns HTTP 400', async () => {
  const result = await postLogin({ identifier: 'not a valid user!', password });
  assert.equal(result.response.status, 400);
  assert.equal(result.body.error.code, 'VALIDATION_ERROR');
});

test('issued JWT is valid and its expiration follows configuration', async () => {
  const { response } = await postLogin({ identifier: username, password });
  const token = tokenFromCookie(response);
  const claims = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
  assert.ok(claims.exp > claims.iat);
  assert.ok(claims.exp - claims.iat <= 7 * 24 * 60 * 60);
});

test('invalid JWT is rejected by /auth/me', async () => {
  const response = await getCurrentAccount('not.a.valid.jwt');
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error.code, 'UNAUTHENTICATED');
});

test('JWT signed with the wrong secret is rejected by /auth/me', async () => {
  const token = jwt.sign({ sub: accountId }, 'a-different-secret-that-is-not-configured', {
    algorithm: 'HS256',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    jwtid: randomUUID(),
    expiresIn: '1m',
  });
  const response = await getCurrentAccount(token);
  const body = await response.json();
  assert.equal(response.status, 401);
  assert.equal(body.error.code, 'UNAUTHENTICATED');
  assert.doesNotMatch(JSON.stringify(body), /secret|signature|jwt/i);
});

test('expired JWT is rejected by /auth/me', async () => {
  const token = jwt.sign({ sub: accountId, iat: Math.floor(Date.now() / 1000) - 60 }, env.JWT_SECRET, {
    algorithm: 'HS256',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    jwtid: randomUUID(),
    expiresIn: 1,
  });
  const response = await getCurrentAccount(token);
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error.code, 'UNAUTHENTICATED');
});

test('missing JWT is rejected by /auth/me', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/me`);
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error.code, 'UNAUTHENTICATED');
});

test('valid JWT accesses /auth/me and returns only public account fields', async () => {
  const token = issueAccessToken(accountId);
  const response = await getCurrentAccount(token);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.user.id, accountId);
  assert.equal(body.user.fullName, 'Temporary Login Verification');
  assert.equal(Object.hasOwn(body.user, 'passwordHash'), false);
  assert.equal(Object.hasOwn(body.user, 'password'), false);
});

test('database failures on login and /auth/me return safe HTTP 503 errors', async () => {
  const loginFailureApp = express();
  loginFailureApp.use(express.json());
  loginFailureApp.post('/api/v1/auth/login', validateLoginBody, createLoginHandler({
    authenticate: (credentials) => loginAccount(credentials, {
      account: {
        findUnique: async () => {
          throw Object.assign(new Error('private database connection details'), { code: 'P1001' });
        },
      },
    }),
  }));
  loginFailureApp.use(errorHandler);

  const meFailureApp = express();
  meFailureApp.get('/api/v1/auth/me', requireAuthentication, createCurrentAccountHandler({
    getAccount: (id) => getAccountById(id, {
      account: {
        findUnique: async () => {
          throw Object.assign(new Error('private database connection details'), { code: 'P1001' });
        },
      },
    }),
  }));
  meFailureApp.use(errorHandler);

  const loginFailureServer = loginFailureApp.listen(0);
  const meFailureServer = meFailureApp.listen(0);
  try {
    await Promise.all([
      new Promise((resolve, reject) => {
        loginFailureServer.once('listening', resolve);
        loginFailureServer.once('error', reject);
      }),
      new Promise((resolve, reject) => {
        meFailureServer.once('listening', resolve);
        meFailureServer.once('error', reject);
      }),
    ]);

    const loginResponse = await fetch(`http://127.0.0.1:${loginFailureServer.address().port}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: username, password }),
    });
    const loginBody = await loginResponse.json();
    assert.equal(loginResponse.status, 503);
    assert.equal(loginBody.error.code, 'DATABASE_UNAVAILABLE');
    assert.doesNotMatch(JSON.stringify(loginBody), /private database connection details/);

    const meResponse = await fetch(`http://127.0.0.1:${meFailureServer.address().port}/api/v1/auth/me`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=${issueAccessToken(accountId)}` },
    });
    const meBody = await meResponse.json();
    assert.equal(meResponse.status, 503);
    assert.equal(meBody.error.code, 'DATABASE_UNAVAILABLE');
    assert.doesNotMatch(JSON.stringify(meBody), /private database connection details/);
  } finally {
    await Promise.all([
      new Promise((resolve) => loginFailureServer.close(resolve)),
      new Promise((resolve) => meFailureServer.close(resolve)),
    ]);
  }
});

test('multiple simultaneous login requests are handled safely by the login handler', async () => {
  const parallelApp = express();
  parallelApp.use(express.json());
  parallelApp.post('/api/v1/auth/login', validateLoginBody, createLoginHandler({
    authenticate: async () => ({
      id: accountId,
      fullName: 'Parallel Login Test',
      username,
      email,
      createdAt: new Date().toISOString(),
    }),
    tokenIssuer: () => issueAccessToken(accountId),
  }));
  parallelApp.use(errorHandler);
  const parallelServer = parallelApp.listen(0);
  await new Promise((resolve, reject) => {
    parallelServer.once('listening', resolve);
    parallelServer.once('error', reject);
  });
  try {
    const parallelBase = `http://127.0.0.1:${parallelServer.address().port}`;
    const results = await Promise.all(Array.from({ length: 5 }, () => fetch(`${parallelBase}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: username, password }),
    })));
    assert.deepEqual(results.map(({ status }) => status), Array(5).fill(200));
    for (const response of results) {
      assert.match(response.headers.get('set-cookie') ?? '', /HttpOnly/i);
      const body = await response.json();
      assert.equal(body.user.id, accountId);
      assert.equal(Object.hasOwn(body.user, 'passwordHash'), false);
    }
  } finally {
    await new Promise((resolve) => parallelServer.close(resolve));
  }
});
