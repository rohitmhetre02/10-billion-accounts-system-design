import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import express from 'express';
import { createRegistrationHandler } from '../src/controllers/registration.controller.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { registerAccount } from '../src/services/registration.service.js';
import { validateRegistrationBody } from '../src/validators/registration.validator.js';

const input = {
  fullName: 'Reliability Test',
  username: `acretry${randomUUID().replaceAll('-', '').slice(0, 10)}`,
  email: `retry-${randomUUID()}@example.invalid`,
  password: 'Reliability-Test-123',
};
let server;
let baseUrl;
let registrationOptions = {};

before(async () => {
  const testApp = express();
  testApp.use(express.json());
  testApp.post('/api/v1/auth/register', validateRegistrationBody, createRegistrationHandler({
    register: (registration) => registerAccount(registration, {
      hashPassword: async () => '$2b$12$test-hash-only',
      saltRounds: 12,
      ...registrationOptions,
    }),
  }));
  testApp.use(errorHandler);
  server = testApp.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

function useRegistrationOptions(options) {
  registrationOptions = options;
}

async function requestRegistration() {
  const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return { status: response.status, body: await response.json() };
}

test('connection failures return safe 503 without database details', async () => {
  useRegistrationOptions({
    client: { account: { create: async () => { throw Object.assign(new Error('private host and credential details'), { code: 'P1001' }); } } },
  });
  const result = await requestRegistration();
  assert.equal(result.status, 503);
  assert.equal(result.body.error.code, 'DATABASE_UNAVAILABLE');
  assert.doesNotMatch(JSON.stringify(result.body), /private host|credential details|stack/i);
});

test('transient connection reset is handled as temporary database unavailability', async () => {
  useRegistrationOptions({
    client: { account: { create: async () => { throw Object.assign(new Error('socket details'), { code: 'ECONNRESET' }); } } },
  });
  const result = await requestRegistration();
  assert.equal(result.status, 503);
  assert.equal(result.body.error.code, 'DATABASE_UNAVAILABLE');
  assert.doesNotMatch(JSON.stringify(result.body), /socket details|stack/i);
});

test('known CockroachDB serialization conflicts retry with bounded backoff and can succeed', async () => {
  let attempts = 0;
  const delays = [];
  useRegistrationOptions({
    client: { account: { create: async ({ select }) => {
      attempts += 1;
      if (attempts === 1) throw Object.assign(new Error('serialization conflict'), { code: '40001' });
      if (attempts === 2) throw Object.assign(new Error('serialization retry'), { code: 'P2034' });
      assert.equal(select.passwordHash, undefined);
      return { id: randomUUID(), fullName: input.fullName, username: input.username, email: input.email, createdAt: new Date() };
    } } },
    wait: async (milliseconds) => delays.push(milliseconds),
  });
  const result = await requestRegistration();
  assert.equal(result.status, 201);
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [20, 40]);
  assert.equal(Object.hasOwn(result.body.data.user, 'passwordHash'), false);
});

test('serialization retry exhaustion stops after three attempts and returns safe 503', async () => {
  let attempts = 0;
  const delays = [];
  useRegistrationOptions({
    client: { account: { create: async () => {
      attempts += 1;
      throw Object.assign(new Error('private retry trace'), { code: '40001' });
    } } },
    wait: async (milliseconds) => delays.push(milliseconds),
  });
  const result = await requestRegistration();
  assert.equal(result.status, 503);
  assert.equal(result.body.error.code, 'DATABASE_RETRY_EXHAUSTED');
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [20, 40]);
  assert.doesNotMatch(JSON.stringify(result.body), /private retry trace|stack/i);
});

test('unique violations return 409 immediately and are not retried', async () => {
  let attempts = 0;
  const delays = [];
  useRegistrationOptions({
    client: { account: { create: async () => {
      attempts += 1;
      throw Object.assign(new Error('duplicate key internal detail'), {
        code: 'P2002',
        meta: { target: ['normalizedUsername'] },
      });
    } } },
    wait: async (milliseconds) => delays.push(milliseconds),
  });
  const result = await requestRegistration();
  assert.equal(result.status, 409);
  assert.equal(result.body.error.code, 'USERNAME_TAKEN');
  assert.equal(attempts, 1);
  assert.deepEqual(delays, []);
  assert.doesNotMatch(JSON.stringify(result.body), /duplicate key internal detail/);
});

test('unexpected database errors return generic 500 without internal details', async () => {
  useRegistrationOptions({
    client: { account: { create: async () => { throw new Error('unexpected private database text'); } } },
  });
  const result = await requestRegistration();
  assert.equal(result.status, 500);
  assert.equal(result.body.error.code, 'INTERNAL_ERROR');
  assert.equal(result.body.error.message, 'An unexpected server error occurred.');
  assert.doesNotMatch(JSON.stringify(result.body), /unexpected private database text|stack/i);
});
