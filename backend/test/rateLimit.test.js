import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';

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
  if (server) await new Promise((resolve) => server.close(resolve));
});

test('login-specific limiter permits ten requests, returns 429 on the next, and leaves /auth/me available', async () => {
  const statuses = [];
  for (let index = 0; index < 10; index += 1) {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    statuses.push(response.status);
    if (response.status !== 400) await response.arrayBuffer();
  }
  assert.deepEqual(statuses, Array(10).fill(400));

  const limited = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const limitedBody = await limited.json();
  assert.equal(limited.status, 429);
  assert.equal(limitedBody.error.code, 'RATE_LIMITED');

  const unrelated = await fetch(`${baseUrl}/api/v1/auth/me`);
  assert.equal(unrelated.status, 401);
  assert.equal((await unrelated.json()).error.code, 'UNAUTHENTICATED');
});

test('global API limiter allows requests below its 100-request threshold and then returns 429', async () => {
  const statuses = [];
  for (let index = 0; index < 100; index += 1) {
    const response = await fetch(`${baseUrl}/api/v1/rate-check-${index}`);
    statuses.push(response.status);
    if (response.status !== 404) await response.arrayBuffer();
  }
  assert.deepEqual(statuses.slice(0, 88), Array(88).fill(404));
  assert.deepEqual(statuses.slice(88), Array(12).fill(429));

  const limited = await fetch(`${baseUrl}/api/v1/rate-check-over-limit`);
  const body = await limited.json();
  assert.equal(limited.status, 429);
  assert.equal(body.error.code, 'RATE_LIMITED');
});
