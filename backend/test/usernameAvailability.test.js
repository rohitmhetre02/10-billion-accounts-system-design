import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import express from 'express';
import { app } from '../src/app.js';
import { createUsernameAvailabilityHandler } from '../src/controllers/usernameAvailability.controller.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { prisma } from '../src/lib/prisma.js';
import { validateUsernameAvailabilityQuery } from '../src/validators/usernameAvailability.validator.js';
import { checkUsernameAvailability } from '../src/services/usernameAvailability.service.js';

const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
const testId = randomUUID();
const existingUsername = `acexisting${suffix}`;
const email = `acexisting-${suffix}@example.invalid`;
let server;
let baseUrl;

before(async () => {
  await prisma.account.create({
    data: {
      id: testId,
      fullName: 'Temporary Username Availability Test',
      username: existingUsername,
      normalizedUsername: existingUsername.toLowerCase(),
      email,
      normalizedEmail: email.toLowerCase(),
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
  await prisma.account.deleteMany({ where: { id: testId } });
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

async function check(username) {
  const url = new URL('/api/v1/availability/username', baseUrl);
  if (username !== undefined) url.searchParams.set('username', username);
  return fetch(url);
}

test('unused username is available in the real database', async () => {
  const username = `acfree${suffix}`;
  const response = await check(username);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    data: { username, available: true },
  });
});

test('existing username is unavailable', async () => {
  const response = await check(existingUsername);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    data: { username: existingUsername, available: false },
  });
});

test('uppercase and lowercase variants use the same normalized username', async () => {
  const response = await check(existingUsername.toUpperCase());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    data: { username: existingUsername, available: false },
  });
});

test('leading and trailing whitespace is trimmed before lookup', async () => {
  const response = await check(`  ${existingUsername}  `);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    data: { username: existingUsername, available: false },
  });
});

test('username shorter than three characters is rejected with HTTP 400', async () => {
  const response = await check('ab');
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.success, false);
  assert.match(body.error.details[0].message, /at least 3/);
});

test('username longer than thirty characters is rejected with HTTP 400', async () => {
  const response = await check('a'.repeat(31));
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.success, false);
  assert.match(body.error.details[0].message, /no more than 30/);
});

test('special characters and embedded spaces are rejected with HTTP 400', async () => {
  for (const username of ['bad-name', 'bad name']) {
    const response = await check(username);
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.success, false);
    assert.match(body.error.details[0].message, /only English letters/);
  }
});

test('missing username is rejected with HTTP 400', async () => {
  const response = await check(undefined);
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.match(body.error.message, /required/i);
});

test('database failure produces a safe HTTP 503 response', async () => {
  const failureApp = express();
  const lookup = (normalizedUsername) => checkUsernameAvailability(normalizedUsername, {
    account: {
      findUnique: async () => {
        throw new Error('private connection detail');
      },
    },
  });
  failureApp.get(
    '/api/v1/availability/username',
    validateUsernameAvailabilityQuery,
    createUsernameAvailabilityHandler({ lookup }),
  );
  failureApp.use(errorHandler);
  const failureServer = failureApp.listen(0);
  try {
    await new Promise((resolve, reject) => {
      failureServer.once('listening', resolve);
      failureServer.once('error', reject);
    });
    const response = await fetch(`http://127.0.0.1:${failureServer.address().port}/api/v1/availability/username?username=valid_name`);
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error.code, 'DATABASE_UNAVAILABLE');
    assert.doesNotMatch(JSON.stringify(body), /private connection detail/);
  } finally {
    await new Promise((resolve) => failureServer.close(resolve));
  }
});
