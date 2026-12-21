import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';

const accountId = randomUUID();
const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
const username = `acparallel${suffix}`;
const email = `parallel-${suffix}@example.invalid`;
const password = 'Parallel-Login-123';
let server;
let baseUrl;

before(async () => {
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
  await prisma.account.create({
    data: {
      id: accountId,
      fullName: 'Temporary Parallel Login',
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

test('five simultaneous valid login requests return public users and HttpOnly cookies', async () => {
  const responses = await Promise.all(Array.from({ length: 5 }, () => fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: username, password }),
  })));
  assert.deepEqual(responses.map(({ status }) => status), Array(5).fill(200));
  for (const response of responses) {
    assert.match(response.headers.get('set-cookie') ?? '', /HttpOnly/i);
    const body = await response.json();
    assert.equal(body.user.id, accountId);
    assert.equal(Object.hasOwn(body.user, 'passwordHash'), false);
    assert.equal(JSON.stringify(body).includes(password), false);
  }
});
