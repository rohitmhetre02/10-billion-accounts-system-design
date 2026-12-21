import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import express from 'express';
import { app } from '../src/app.js';
import { createEmailAvailabilityHandler } from '../src/controllers/emailAvailability.controller.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { prisma } from '../src/lib/prisma.js';
import { checkEmailAvailability } from '../src/services/emailAvailability.service.js';
import { validateEmailAvailabilityQuery } from '../src/validators/emailAvailability.validator.js';

const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
const plusId = randomUUID();
const dottedId = randomUUID();
const plusEmail = `rohit+signup-${suffix}@example.invalid`;
const dottedEmail = `first.last-${suffix}@example.invalid`;
const dottedlessEmail = `firstlast-${suffix}@example.invalid`;
let server;
let baseUrl;

before(async () => {
  await prisma.account.create({
    data: {
      id: plusId,
      fullName: 'Temporary Plus Email Verification',
      username: `acplus${suffix}`,
      normalizedUsername: `acplus${suffix}`,
      email: plusEmail,
      normalizedEmail: plusEmail.toLowerCase(),
      passwordHash: 'temporary-test-hash',
    },
    select: { id: true },
  });
  await prisma.account.create({
    data: {
      id: dottedId,
      fullName: 'Temporary Dotted Email Verification',
      username: `acdotted${suffix}`,
      normalizedUsername: `acdotted${suffix}`,
      email: dottedEmail,
      normalizedEmail: dottedEmail.toLowerCase(),
      passwordHash: 'temporary-test-hash',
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
  await prisma.account.deleteMany({ where: { id: { in: [plusId, dottedId] } } });
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

async function check(email) {
  const url = new URL('/api/v1/availability/email', baseUrl);
  if (email !== undefined) url.searchParams.set('email', email);
  return fetch(url);
}

test('unregistered email is available in the real database', async () => {
  const email = `unused-${suffix}@example.invalid`;
  const response = await check(email);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    data: { email, available: true },
  });
});

test('existing email is unavailable', async () => {
  const response = await check(plusEmail);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    data: { email: plusEmail.toLowerCase(), available: false },
  });
});

test('uppercase and lowercase email variants use the same normalized value', async () => {
  const response = await check(plusEmail.toUpperCase());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    data: { email: plusEmail.toLowerCase(), available: false },
  });
});

test('leading and trailing whitespace is trimmed before lookup', async () => {
  const response = await check(`  ${plusEmail}  `);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    data: { email: plusEmail.toLowerCase(), available: false },
  });
});

test('invalid email format returns HTTP 400', async () => {
  const response = await check('not-an-email');
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.match(body.error.message, /valid email/i);
});

test('empty email returns HTTP 400', async () => {
  const response = await check('   ');
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.match(body.error.message, /required/i);
});

test('missing email returns HTTP 400', async () => {
  const response = await check(undefined);
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.match(body.error.message, /required/i);
});

test('plus-address suffix is preserved during normalization', async () => {
  const response = await check(plusEmail);
  const body = await response.json();
  assert.equal(body.data.email, plusEmail.toLowerCase());
  assert.equal(body.data.available, false);
  assert.equal((await check(`rohit@example.invalid`)).status, 200);
});

test('dots are preserved and a dotted address differs from its dottedless variant', async () => {
  const dotted = await check(dottedEmail);
  const dottedless = await check(dottedlessEmail);
  assert.deepEqual(await dotted.json(), {
    success: true,
    data: { email: dottedEmail.toLowerCase(), available: false },
  });
  assert.deepEqual(await dottedless.json(), {
    success: true,
    data: { email: dottedlessEmail.toLowerCase(), available: true },
  });
});

test('database failure returns a safe HTTP 503 response', async () => {
  const failureApp = express();
  const lookup = (normalizedEmail) => checkEmailAvailability(normalizedEmail, {
    account: {
      findUnique: async () => {
        throw new Error('private connection detail');
      },
    },
  });
  failureApp.get(
    '/api/v1/availability/email',
    validateEmailAvailabilityQuery,
    createEmailAvailabilityHandler({ lookup }),
  );
  failureApp.use(errorHandler);
  const failureServer = failureApp.listen(0);
  try {
    await new Promise((resolve, reject) => {
      failureServer.once('listening', resolve);
      failureServer.once('error', reject);
    });
    const response = await fetch(`http://127.0.0.1:${failureServer.address().port}/api/v1/availability/email?email=valid%40example.invalid`);
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error.code, 'DATABASE_UNAVAILABLE');
    assert.doesNotMatch(JSON.stringify(body), /private connection detail/);
  } finally {
    await new Promise((resolve) => failureServer.close(resolve));
  }
});
