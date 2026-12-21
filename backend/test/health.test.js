import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import express from 'express';
import { createHealthHandler } from '../src/controllers/health.controller.js';
import { app as apiApp } from '../src/app.js';

const servers = new Set();
let realApiServer;

after(async () => {
  await Promise.all([...servers].map((server) => new Promise((resolve) => server.close(resolve))));
  if (realApiServer) await new Promise((resolve) => realApiServer.close(resolve));
});

async function requestHealth({ database = 'up', redis = 'up' } = {}) {
  const app = express();
  app.get('/api/v1/health', createHealthHandler({
    checkDatabase: async () => {
      if (database === 'down') throw new Error('private database address');
    },
    checkRedis: async () => redis,
  }));
  const server = app.listen(0);
  servers.add(server);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/health`);
  return { status: response.status, body: await response.json() };
}

test('health reports Redis connected while database and application are healthy', async () => {
  const result = await requestHealth({ database: 'up', redis: 'up' });
  assert.equal(result.status, 200);
  assert.equal(result.body.success, true);
  assert.deepEqual(result.body.status, { application: 'up', database: 'up', redis: 'up' });
});

test('Redis-only outage keeps health successful and reports database fallback', async () => {
  const result = await requestHealth({ database: 'up', redis: 'down' });
  assert.equal(result.status, 200);
  assert.equal(result.body.success, true);
  assert.deepEqual(result.body.status, { application: 'up', database: 'up', redis: 'down' });
  assert.match(result.body.message, /database fallback active/);
});

test('missing optional Redis is reported without marking the application unhealthy', async () => {
  const result = await requestHealth({ database: 'up', redis: 'not_configured' });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.status, { application: 'up', database: 'up', redis: 'not_configured' });
});

test('database outage reports application up and returns 503 without internal details', async () => {
  const result = await requestHealth({ database: 'down', redis: 'down' });
  assert.equal(result.status, 503);
  assert.equal(result.body.success, false);
  assert.deepEqual(result.body.status, { application: 'up', database: 'down', redis: 'down' });
  assert.doesNotMatch(JSON.stringify(result.body), /private database address|stack/i);
});

test('real health endpoint reports the configured CockroachDB connection and optional Redis state', async () => {
  realApiServer = apiApp.listen(0);
  await new Promise((resolve, reject) => {
    realApiServer.once('listening', resolve);
    realApiServer.once('error', reject);
  });
  const response = await fetch(`http://127.0.0.1:${realApiServer.address().port}/api/v1/health`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status.application, 'up');
  assert.equal(body.status.database, 'up');
  assert.ok(['up', 'down', 'not_configured'].includes(body.status.redis));
});
