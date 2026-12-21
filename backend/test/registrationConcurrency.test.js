import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
const createdIds = new Set();
let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (createdIds.size) {
    await prisma.account.deleteMany({ where: { id: { in: [...createdIds] } } });
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

function username(label) {
  return `ac${label}${suffix}`.slice(0, 30);
}

function email(label) {
  return `ac-${label}-${suffix}@example.invalid`;
}

function payload(label, overrides = {}) {
  return {
    fullName: 'AccountCheck Concurrency Test',
    username: username(label),
    email: email(label),
    password: 'Concurrency-Secure-123',
    ...overrides,
  };
}

async function register(body) {
  const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const bodyJson = await response.json();
  if (response.status === 201) createdIds.add(bodyJson.data.user.id);
  return { status: response.status, body: bodyJson };
}

async function availability(field, value) {
  const query = new URLSearchParams({ [field]: value });
  const response = await fetch(`${baseUrl}/api/v1/availability/${field}?${query}`);
  return { status: response.status, body: await response.json() };
}

function assertOneWinner(results, expectedConflicts, expectedCodes = []) {
  assert.equal(results.filter(({ status }) => status === 201).length, 1);
  assert.equal(results.filter(({ status }) => status === 409).length, expectedConflicts);
  for (const result of results.filter(({ status }) => status === 409)) {
    assert.ok(expectedCodes.includes(result.body.error.code), JSON.stringify(result.body.error));
  }
}

async function rowsWhere(where) {
  return prisma.account.findMany({
    where,
    select: {
      id: true,
      fullName: true,
      username: true,
      normalizedUsername: true,
      email: true,
      normalizedEmail: true,
      passwordHash: true,
    },
  });
}

test('concurrent registrations with one username and different emails create one row', async () => {
  const shared = username('sharedusername');
  const results = await Promise.all(Array.from({ length: 5 }, (_, i) =>
    register(payload(`usera${i}`, { username: shared }))));
  assertOneWinner(results, 4, ['USERNAME_TAKEN']);
  const rows = await rowsWhere({ normalizedUsername: shared });
  assert.equal(rows.length, 1);
});

test('concurrent registrations with one email and different usernames create one row', async () => {
  const shared = email('sharedemail');
  const results = await Promise.all(Array.from({ length: 5 }, (_, i) =>
    register(payload(`emaila${i}`, { email: shared }))));
  assertOneWinner(results, 4, ['EMAIL_TAKEN']);
  const rows = await rowsWhere({ normalizedEmail: shared });
  assert.equal(rows.length, 1);
});

test('concurrent registrations with the same username and email create one row', async () => {
  const body = payload('bothsame');
  const results = await Promise.all(Array.from({ length: 5 }, () => register(body)));
  assertOneWinner(results, 4, ['USERNAME_TAKEN', 'EMAIL_TAKEN', 'IDENTIFIER_TAKEN']);
  const rows = await rowsWhere({
    OR: [
      { normalizedUsername: body.username },
      { normalizedEmail: body.email },
    ],
  });
  assert.equal(rows.length, 1);
});

test('concurrent username casing variants share one normalized unique key', async () => {
  const base = username('caseuser');
  const results = await Promise.all(Array.from({ length: 5 }, (_, i) =>
    register(payload(`caseua${i}`, { username: i % 2 ? base.toUpperCase() : base }))));
  assertOneWinner(results, 4, ['USERNAME_TAKEN']);
  const rows = await rowsWhere({ normalizedUsername: base.toLowerCase() });
  assert.equal(rows.length, 1);
});

test('concurrent email casing variants share one normalized unique key', async () => {
  const base = email('case-email');
  const results = await Promise.all(Array.from({ length: 5 }, (_, i) =>
    register(payload(`caseea${i}`, { email: i % 2 ? base.toUpperCase() : base }))));
  assertOneWinner(results, 4, ['EMAIL_TAKEN']);
  const rows = await rowsWhere({ normalizedEmail: base.toLowerCase() });
  assert.equal(rows.length, 1);
});

test('bounded batch of concurrent unique registrations all succeed with intact records', async () => {
  const requestCount = 10;
  const requests = Array.from({ length: requestCount }, (_, i) => register(payload(`batch${i}`)));
  const results = await Promise.all(requests);
  assert.equal(results.filter(({ status }) => status === 201).length, requestCount);
  assert.equal(results.filter(({ status }) => status !== 201).length, 0);

  const ids = results.map(({ body }) => body.data.user.id);
  const rows = await rowsWhere({ id: { in: ids } });
  assert.equal(rows.length, requestCount);
  assert.equal(new Set(rows.map((row) => row.normalizedUsername)).size, requestCount);
  assert.equal(new Set(rows.map((row) => row.normalizedEmail)).size, requestCount);
  for (const row of rows) {
    assert.ok(row.fullName && row.username && row.email && row.passwordHash);
    assert.equal(row.username, row.normalizedUsername);
    assert.equal(row.email, row.normalizedEmail);
    assert.match(row.passwordHash, /^\$2[aby]\$\d\d\$/);
  }
  for (const result of results) {
    assert.equal(Object.hasOwn(result.body.data.user, 'passwordHash'), false);
    assert.equal(Object.hasOwn(result.body.data.user, 'password'), false);
  }
});

test('availability checks are advisory for a username and concurrent registration picks one winner', async () => {
  const shared = username('advisoryuser');
  const checks = await Promise.all([
    availability('username', shared),
    availability('username', shared),
  ]);
  assert.deepEqual(checks.map(({ status, body }) => [status, body.data.available]), [[200, true], [200, true]]);

  const results = await Promise.all([
    register(payload('advisoryua', { username: shared })),
    register(payload('advisoryub', { username: shared })),
  ]);
  assertOneWinner(results, 1, ['USERNAME_TAKEN']);
  assert.equal((await rowsWhere({ normalizedUsername: shared })).length, 1);
});

test('availability checks are advisory for an email and concurrent registration picks one winner', async () => {
  const shared = email('advisory-email');
  const checks = await Promise.all([
    availability('email', shared),
    availability('email', shared),
  ]);
  assert.deepEqual(checks.map(({ status, body }) => [status, body.data.available]), [[200, true], [200, true]]);

  const results = await Promise.all([
    register(payload('advisoryea', { email: shared })),
    register(payload('advisoryeb', { email: shared })),
  ]);
  assertOneWinner(results, 1, ['EMAIL_TAKEN']);
  assert.equal((await rowsWhere({ normalizedEmail: shared })).length, 1);
});

test('all concurrency-created database rows have unique normalized identifiers and required bcrypt data', async () => {
  const rows = await rowsWhere({ id: { in: [...createdIds] } });
  assert.equal(rows.length, createdIds.size);
  assert.equal(new Set(rows.map((row) => row.normalizedUsername)).size, rows.length);
  assert.equal(new Set(rows.map((row) => row.normalizedEmail)).size, rows.length);
  for (const row of rows) {
    assert.ok(row.fullName && row.username && row.email && row.passwordHash);
    assert.equal(row.username, row.normalizedUsername);
    assert.equal(row.email, row.normalizedEmail);
    assert.match(row.passwordHash, /^\$2[aby]\$\d\d\$/);
  }
});
