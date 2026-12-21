import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import { createEmailAvailabilityHandler } from '../src/controllers/emailAvailability.controller.js';
import { createUsernameAvailabilityHandler } from '../src/controllers/usernameAvailability.controller.js';
import { createAvailabilityCache, availabilityCacheKey } from '../src/services/availabilityCache.service.js';
import { checkEmailAvailability } from '../src/services/emailAvailability.service.js';
import { checkUsernameAvailability } from '../src/services/usernameAvailability.service.js';
import { registerAccount } from '../src/services/registration.service.js';
import { validateEmailAvailabilityQuery } from '../src/validators/emailAvailability.validator.js';
import { validateUsernameAvailabilityQuery } from '../src/validators/usernameAvailability.validator.js';

let clock = 0;
let redis;
let cache;

before(async () => {
  redis = createMemoryRedis(() => clock);
  cache = createAvailabilityCache({
    getClient: async () => redis,
    ttlSeconds: 30,
    warn: () => {},
  });
});

function createMemoryRedis(now = () => clock) {
  const values = new Map();
  const redisClient = {
    isReady: true,
    async get(key) {
      const record = values.get(key);
      if (!record) return null;
      if (record.expiresAt <= now()) {
        values.delete(key);
        return null;
      }
      return record.value;
    },
    async set(key, value, options = {}) {
      values.set(key, { value, expiresAt: now() + options.EX * 1000 });
      return 'OK';
    },
    async del(key) { return values.delete(key) ? 1 : 0; },
    async ping() { return 'PONG'; },
    values,
  };
  return redisClient;
}

function createDatabase(existing = new Set()) {
  let queryCount = 0;
  return {
    account: {
      async findUnique({ where }) {
        queryCount += 1;
        const [field, value] = Object.entries(where)[0];
        return existing.has(`${field}:${value}`) ? { id: `id-${value}` } : null;
      },
    },
    existing,
    get queryCount() { return queryCount; },
  };
}

test('username and email cache available and unavailable values with the configured TTL', async () => {
  const database = createDatabase(new Set([
    'normalizedUsername:taken_user',
    'normalizedEmail:taken@example.invalid',
  ]));
  const values = [
    ['username', 'free_user', checkUsernameAvailability],
    ['username', 'taken_user', checkUsernameAvailability],
    ['email', 'free@example.invalid', checkEmailAvailability],
    ['email', 'taken@example.invalid', checkEmailAvailability],
  ];
  for (const [kind, value, lookup] of values) {
    assert.equal(await lookup(value, database, cache), kind === 'username'
      ? value === 'free_user'
      : value === 'free@example.invalid');
    assert.equal(await lookup(value, database, cache), kind === 'username'
      ? value === 'free_user'
      : value === 'free@example.invalid');
    const record = redis.values.get(availabilityCacheKey(kind, value));
    assert.ok(record);
    assert.equal(record.expiresAt - clock, 30_000);
  }
  assert.equal(database.queryCount, 4);
  assert.equal(await redis.get('availability:username:free_user'), '1');
  assert.equal(await redis.get('availability:username:taken_user'), '0');
  assert.equal(await redis.get('availability:email:free@example.invalid'), '1');
  assert.equal(await redis.get('availability:email:taken@example.invalid'), '0');
});

test('API normalization makes casing variants use the same username and email cache keys', async () => {
  const database = createDatabase();
  const api = express();
  api.locals.db = database;
  api.get('/api/v1/availability/username', validateUsernameAvailabilityQuery,
    createUsernameAvailabilityHandler({ lookup: (value) => checkUsernameAvailability(value, database, cache) }));
  api.get('/api/v1/availability/email', validateEmailAvailabilityQuery,
    createEmailAvailabilityHandler({ lookup: (value) => checkEmailAvailability(value, database, cache) }));
  const server = api.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/v1/availability`;
    const firstUser = await fetch(`${base}/username?username=Case_User`);
    const secondUser = await fetch(`${base}/username?username=case_user`);
    const firstEmail = await fetch(`${base}/email?email=Case%40Example.invalid`);
    const secondEmail = await fetch(`${base}/email?email=case%40example.invalid`);
    assert.equal((await firstUser.json()).data.username, 'case_user');
    assert.equal((await secondUser.json()).data.username, 'case_user');
    assert.equal((await firstEmail.json()).data.email, 'case@example.invalid');
    assert.equal((await secondEmail.json()).data.email, 'case@example.invalid');
    assert.equal(database.queryCount, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('expired cache entry is refreshed from CockroachDB adapter', async () => {
  const database = createDatabase();
  const value = 'expires_user';
  assert.equal(await checkUsernameAvailability(value, database, cache), true);
  database.existing.add(`normalizedUsername:${value}`);
  clock += 30_001;
  assert.equal(await checkUsernameAvailability(value, database, cache), false);
  assert.equal(database.queryCount, 2);
});

test('Redis connection failure falls back to the database', async () => {
  const failingCache = createAvailabilityCache({
    getClient: async () => { throw new Error('private redis connection'); },
    warn: () => {},
  });
  const database = createDatabase();
  assert.equal(await checkUsernameAvailability('fallback_user', database, failingCache), true);
  assert.equal(database.queryCount, 1);
});

test('Redis command timeout falls back to the database', async () => {
  let redisCalls = 0;
  const timeoutCache = createAvailabilityCache({
    getClient: async () => ({
      isReady: true,
      async get() { redisCalls += 1; throw new Error('private redis timeout'); },
      async set() { throw new Error('private redis timeout'); },
    }),
    now: () => clock,
    cooldownMs: 1000,
    warn: () => {},
  });
  const database = createDatabase(new Set(['normalizedEmail:known@example.invalid']));
  assert.equal(await checkEmailAvailability('known@example.invalid', database, timeoutCache), false);
  assert.equal(await checkEmailAvailability('known@example.invalid', database, timeoutCache), false);
  assert.equal(redisCalls, 1);
  assert.equal(database.queryCount, 2);
  clock += 1001;
  assert.equal(await checkEmailAvailability('known@example.invalid', database, timeoutCache), false);
  assert.equal(redisCalls, 2);
  assert.equal(database.queryCount, 3);
});

test('registration invalidates both cached available results only after database insertion succeeds', async () => {
  const database = createDatabase();
  const normalizedUsername = 'new_user';
  const normalizedEmail = 'new@example.invalid';
  assert.equal(await checkUsernameAvailability(normalizedUsername, database, cache), true);
  assert.equal(await checkEmailAvailability(normalizedEmail, database, cache), true);
  assert.equal(await redis.get(availabilityCacheKey('username', normalizedUsername)), '1');
  assert.equal(await redis.get(availabilityCacheKey('email', normalizedEmail)), '1');

  let inserted = false;
  const accountClient = {
    account: {
      async create({ data }) {
        inserted = true;
        database.existing.add(`normalizedUsername:${data.normalizedUsername}`);
        database.existing.add(`normalizedEmail:${data.normalizedEmail}`);
        return { id: 'new-id', fullName: data.fullName, username: data.username, email: data.email, createdAt: new Date() };
      },
      findUnique: database.account.findUnique,
    },
  };
  await registerAccount({
    fullName: 'New User',
    username: normalizedUsername,
    normalizedUsername,
    email: normalizedEmail,
    normalizedEmail,
    password: 'SecurePassword123',
  }, {
    client: accountClient,
    cache,
    hashPassword: async () => '$2b$12$mocked-password-hash',
    saltRounds: 12,
  });
  assert.equal(inserted, true);
  assert.equal(await redis.get(availabilityCacheKey('username', normalizedUsername)), null);
  assert.equal(await redis.get(availabilityCacheKey('email', normalizedEmail)), null);
  assert.equal(await checkUsernameAvailability(normalizedUsername, accountClient, cache), false);
  assert.equal(await checkEmailAvailability(normalizedEmail, accountClient, cache), false);
});

test('cache invalidation failure does not fail a successful registration', async () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (line) => warnings.push(String(line));
  try {
    const result = await registerAccount({
      fullName: 'New User',
      username: 'invalidate_user',
      normalizedUsername: 'invalidate_user',
      email: 'invalidate@example.invalid',
      normalizedEmail: 'invalidate@example.invalid',
      password: 'SecurePassword123',
    }, {
      client: { account: { create: async () => ({ id: 'success-id' }) } },
      cache: { invalidate: async () => { throw new Error('secret Redis details'); } },
      hashPassword: async () => 'hash',
    });
    assert.equal(result.user.id, 'success-id');
    assert.equal(warnings.length, 2);
    for (const warning of warnings) {
      assert.match(warning, /registration_invalidation_failed/);
      assert.doesNotMatch(warning, /invalidate_user|invalidate@example|secret Redis details/);
    }
  } finally {
    console.warn = originalWarn;
  }
});

test('concurrent availability requests remain safe while the database is the source of truth', async () => {
  const database = createDatabase();
  const results = await Promise.all(Array.from({ length: 10 }, () =>
    checkUsernameAvailability('parallel_user', database, cache)));
  assert.deepEqual(results, Array(10).fill(true));
});

test('cache namespaces separate username and email identifiers', () => {
  assert.equal(availabilityCacheKey('username', 'same'), 'availability:username:same');
  assert.equal(availabilityCacheKey('email', 'same'), 'availability:email:same');
});
