import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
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
  if (createdIds.size > 0) {
    await prisma.account.deleteMany({ where: { id: { in: [...createdIds] } } });
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

function uniqueUsername(label) {
  return `ac${label}${suffix}`;
}

function uniqueEmail(label) {
  return `ac-${label}-${suffix}@example.invalid`;
}

function payload(label, overrides = {}) {
  return {
    fullName: 'Rohit Mhetre',
    username: uniqueUsername(label),
    email: uniqueEmail(label),
    password: 'SecurePassword123',
    ...overrides,
  };
}

async function sendRegistration(body) {
  const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (response.status === 201 && data.data?.user?.id) createdIds.add(data.data.user.id);
  return { status: response.status, body: data };
}

test('valid registration creates a normalized account and returns only public fields', async () => {
  const result = await sendRegistration(payload('valid', {
    fullName: '  Rohit Mhetre  ',
    username: 'Rohit_Dev' + suffix.slice(0, 3),
    email: `Rohit-${suffix}@Example.com`,
  }));
  assert.equal(result.status, 201);
  assert.equal(result.body.success, true);
  assert.equal(result.body.message, 'Account registered successfully');
  assert.equal(result.body.data.user.fullName, 'Rohit Mhetre');
  assert.equal(result.body.data.user.username, result.body.data.user.username.toLowerCase());
  assert.equal(result.body.data.user.email, result.body.data.user.email.toLowerCase());
  assert.equal(Object.hasOwn(result.body.data.user, 'password'), false);
  assert.equal(Object.hasOwn(result.body.data.user, 'passwordHash'), false);
});

test('missing fullName returns HTTP 400', async () => {
  const body = payload('no-name');
  delete body.fullName;
  const result = await sendRegistration(body);
  assert.equal(result.status, 400);
  assert.equal(result.body.error.code, 'VALIDATION_ERROR');
  assert.equal(result.body.error.details[0].field, 'fullName');
});

test('invalid username returns HTTP 400', async () => {
  const result = await sendRegistration(payload('bad-name', { username: 'bad user' }));
  assert.equal(result.status, 400);
  assert.equal(result.body.error.details.some((detail) => detail.field === 'username'), true);
});

test('invalid email returns HTTP 400', async () => {
  const result = await sendRegistration(payload('bad-email', { email: 'not-an-email' }));
  assert.equal(result.status, 400);
  assert.equal(result.body.error.details.some((detail) => detail.field === 'email'), true);
});

test('weak password returns HTTP 400', async () => {
  const result = await sendRegistration(payload('weak', { password: 'short' }));
  assert.equal(result.status, 400);
  assert.equal(result.body.error.details.some((detail) => detail.field === 'password'), true);
});

test('duplicate username returns HTTP 409 and identifies username', async () => {
  const original = await sendRegistration(payload('dupeuser'));
  assert.equal(original.status, 201);
  const duplicate = await sendRegistration(payload('dupeuser', { email: uniqueEmail('dupeuser-other') }));
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'USERNAME_TAKEN');
  assert.equal(duplicate.body.error.details[0].field, 'username');
});

test('duplicate email returns HTTP 409 and identifies email', async () => {
  const email = uniqueEmail('dupeemail');
  const original = await sendRegistration(payload('dupeemail', { email }));
  assert.equal(original.status, 201);
  const duplicate = await sendRegistration(payload('dupeemailother', { email }));
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'EMAIL_TAKEN');
  assert.equal(duplicate.body.error.details[0].field, 'email');
});

test('username uniqueness is case-insensitive', async () => {
  const username = uniqueUsername('caseuser');
  assert.equal((await sendRegistration(payload('caseuser', { username }))).status, 201);
  const duplicate = await sendRegistration(payload('caseuserother', {
    username: username.toUpperCase(),
  }));
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'USERNAME_TAKEN');
});

test('email uniqueness is case-insensitive', async () => {
  const email = uniqueEmail('caseemail');
  assert.equal((await sendRegistration(payload('caseemail', { email }))).status, 201);
  const duplicate = await sendRegistration(payload('caseemailother', {
    email: email.toUpperCase(),
  }));
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'EMAIL_TAKEN');
});

test('stored password is a bcrypt hash and is not returned by the API', async () => {
  const password = 'SecurePassword123';
  const result = await sendRegistration(payload('hashcheck', { password }));
  assert.equal(result.status, 201);
  const stored = await prisma.account.findUnique({
    where: { normalizedUsername: result.body.data.user.username },
    select: { passwordHash: true },
  });
  assert.match(stored.passwordHash, /^\$2[aby]\$\d\d\$/);
  assert.equal(await bcrypt.compare(password, stored.passwordHash), true);
  assert.equal(JSON.stringify(result.body).includes(stored.passwordHash), false);
  assert.equal(JSON.stringify(result.body).includes(password), false);
});

test('simultaneous registrations for one username allow exactly one insert', async () => {
  const sharedUsername = uniqueUsername('racesameuser');
  const results = await Promise.all([
    sendRegistration(payload('raceusera', { username: sharedUsername })),
    sendRegistration(payload('raceuserb', { username: sharedUsername })),
  ]);
  assert.equal(results.filter((result) => result.status === 201).length, 1);
  assert.equal(results.filter((result) => result.status === 409).length, 1);
  assert.equal(results.find((result) => result.status === 409).body.error.code, 'USERNAME_TAKEN');
});

test('simultaneous registrations for one email allow exactly one insert', async () => {
  const sharedEmail = uniqueEmail('racesameemail');
  const results = await Promise.all([
    sendRegistration(payload('raceemaila', { email: sharedEmail })),
    sendRegistration(payload('raceemailb', { email: sharedEmail })),
  ]);
  assert.equal(results.filter((result) => result.status === 201).length, 1);
  assert.equal(results.filter((result) => result.status === 409).length, 1);
  assert.equal(results.find((result) => result.status === 409).body.error.code, 'EMAIL_TAKEN');
});
