import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import autocannon from 'autocannon';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { getRedisClient, pingRedis, disconnectRedis } from '../src/lib/redis.js';

const scenarios = new Set([
  'username-hit', 'username-miss', 'email-hit', 'email-miss',
  'registration', 'login', 'mixed', 'db-fallback',
]);
const arg = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0) return process.argv[index + 1];
  const equals = process.argv.find((value) => value.startsWith(`--${name}=`));
  if (equals) return equals.slice(name.length + 3);
  return fallback;
};
const scenario = arg('scenario', process.argv[2] ?? '');
const connections = Number(arg('connections', process.argv[3] ?? '10'));
const duration = Number(arg('duration', process.argv[4] ?? '3'));
const rate = Number(arg('rate', process.argv[5] ?? '5'));
if (!scenarios.has(scenario)) throw new Error(`Choose --scenario from: ${[...scenarios].join(', ')}`);
if (![10, 25, 50, 100].includes(connections)) throw new Error('--connections must be 10, 25, 50, or 100.');
if (!Number.isInteger(duration) || duration < 1 || duration > 30) throw new Error('--duration must be 1–30 seconds.');
if (!Number.isInteger(rate) || rate < 1 || rate > 10) throw new Error('--rate must be 1–10 requests per second.');

const runId = randomUUID().replaceAll('-', '').slice(0, 10);
const usernamePrefix = `bench${runId}`;
const emailPrefix = `bench-${runId}`;
const password = `Benchmark-${randomUUID()}-A1!`;
const createdUserIds = new Set();
const statusCounts = new Map();
const latencySamples = [];
let mixedSequence = 0;
const failures = { non2xx: 0, errors: 0, timeouts: 0, mismatches: 0 };
let server;
let healthTimer;
let benchmarkInstance;
let healthFailure = false;
const runStartedAt = new Date();
const startedAt = Date.now();
const cpuBefore = process.cpuUsage();
const memBefore = process.memoryUsage();

function percentile(values, fraction) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Number(sorted[Math.max(0, Math.ceil(fraction * sorted.length) - 1)].toFixed(2));
}
function average(values) {
  if (values.length === 0) return null;
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2));
}

function countStatus(status, body) {
  statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
  if (status >= 400) failures.non2xx += 1;
  if (status >= 500) failures.server5xx = (failures.server5xx ?? 0) + 1;
  if (status >= 400 && status < 500) failures.client4xx = (failures.client4xx ?? 0) + 1;
  if (status === 201 && scenario !== 'login') {
    try {
      const userId = JSON.parse(body)?.data?.user?.id;
      if (userId) createdUserIds.add(userId);
    } catch { /* response status accounting remains valid */ }
  }
}

async function healthCheck(baseUrl) {
  const response = await fetch(`${baseUrl}/api/v1/health`, { signal: AbortSignal.timeout(3000) });
  const body = await response.json();
  return { ok: response.ok && body.status?.database === 'up', status: body.status };
}

async function prepareRequests(baseUrl, redisStatus) {
  if (scenario.endsWith('-hit')) {
    if (redisStatus !== 'up') throw new Error('SKIP_REAL_REDIS_REQUIRED');
    const kind = scenario.startsWith('username') ? 'username' : 'email';
    const value = kind === 'username' ? `${usernamePrefix}hit` : `${emailPrefix}@example.invalid`;
    const path = `/api/v1/availability/${kind}?${kind}=${encodeURIComponent(value)}`;
    const warm = await fetch(`${baseUrl}${path}`);
    if (!warm.ok) throw new Error(`Cache warm-up failed with HTTP ${warm.status}.`);
    const redis = await getRedisClient();
    const cacheValue = await redis?.get(`availability:${kind}:${value}`);
    if (cacheValue !== '1' && cacheValue !== '0') throw new Error('Redis cache warm-up could not be verified.');
    return { method: 'GET', path, title: `${kind} cached availability` };
  }

  if (scenario === 'username-miss' || scenario === 'email-miss') {
    if (redisStatus !== 'up') throw new Error('SKIP_REAL_REDIS_REQUIRED');
    const kind = scenario.startsWith('username') ? 'username' : 'email';
    return {
      method: 'GET',
      path: `/api/v1/availability/${kind}`,
      setupRequest: (request) => {
        const id = randomUUID().replaceAll('-', '').slice(0, 20);
        request.path = `/api/v1/availability/${kind}?${kind}=${encodeURIComponent(kind === 'username' ? `bm${id}` : `bm${id}@example.invalid`)}`;
        return request;
      },
    };
  }

  if (scenario === 'registration') {
    return {
      method: 'POST', path: '/api/v1/auth/register',
      headers: { 'content-type': 'application/json' },
      setupRequest: (request) => {
        const id = randomUUID().replaceAll('-', '').slice(0, 14);
        const username = `${usernamePrefix}${id}`;
        const email = `${emailPrefix}-${id}@example.invalid`;
        request.body = JSON.stringify({ fullName: 'AccountCheck Benchmark', username, email, password });
        return request;
      },
    };
  }

  if (scenario === 'login') {
    const id = randomUUID().replaceAll('-', '').slice(0, 12);
    const username = `${usernamePrefix}${id}`;
    const email = `${emailPrefix}-${id}@example.invalid`;
    const created = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fullName: 'AccountCheck Benchmark', username, email, password }),
    });
    if (!created.ok) throw new Error(`Login fixture creation failed with HTTP ${created.status}.`);
    const createdBody = await created.json();
    if (createdBody.data?.user?.id) createdUserIds.add(createdBody.data.user.id);
    return {
      method: 'POST', path: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ identifier: username, password }),
    };
  }

  if (scenario === 'mixed') {
    return {
      method: 'GET', path: '/api/v1/availability/username?username=unused',
      setupRequest: (request) => {
        mixedSequence += 1;
        if (mixedSequence % 5 === 0) {
          const id = randomUUID().replaceAll('-', '').slice(0, 14);
          const username = `${usernamePrefix}${id}`;
          const email = `${emailPrefix}-${id}@example.invalid`;
          request.method = 'POST';
          request.path = '/api/v1/auth/register';
          request.headers['content-type'] = 'application/json';
          request.body = JSON.stringify({ fullName: 'AccountCheck Benchmark', username, email, password });
        } else {
          request.method = 'GET';
          request.path = `/api/v1/availability/username?username=${usernamePrefix}${randomUUID().replaceAll('-', '').slice(0, 14)}`;
        }
        return request;
      },
    };
  }

  // db-fallback is intentionally valid only when Redis is not configured or not reachable.
  if (scenario === 'db-fallback' && redisStatus === 'up') {
    throw new Error('Database fallback scenario requires Redis to be unavailable.');
  }
  return {
    method: 'GET', path: '/api/v1/availability/username',
    setupRequest: (request) => {
      request.path = `/api/v1/availability/username?username=bm${randomUUID().replaceAll('-', '').slice(0, 20)}`;
      return request;
    },
  };
}

try {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const before = await healthCheck(baseUrl);
  if (!before.ok) throw new Error('Health pre-check failed; load test was not started.');
  const redisStatus = await pingRedis();
  const request = await prepareRequests(baseUrl, redisStatus);
  healthTimer = setInterval(async () => {
    try {
      if (!(await healthCheck(baseUrl)).ok) {
        healthFailure = true;
        benchmarkInstance?.stop();
      }
    } catch {
      healthFailure = true;
      benchmarkInstance?.stop();
    }
  }, 1000);
  healthTimer.unref();

  const amount = scenario === 'login' ? 9 : scenario === 'registration' ? 10 : scenario === 'mixed' ? 20 : 80;
  const scenarioSetup = request.setupRequest;
  const measuredRequest = {
    ...request,
    setupRequest: (rawRequest, context) => {
      context.benchmarkStartedAt = performance.now();
      return scenarioSetup ? scenarioSetup(rawRequest, context) : rawRequest;
    },
    onResponse: (status, body, context, headers) => {
      if (typeof context.benchmarkStartedAt === 'number') {
        latencySamples.push(performance.now() - context.benchmarkStartedAt);
      }
      countStatus(status, body);
      request.onResponse?.(status, body, context, headers);
    },
  };
  benchmarkInstance = autocannon({
    url: baseUrl,
    connections,
    duration,
    overallRate: rate,
    maxOverallRequests: Math.max(scenario === 'login' ? 9 : 1, Math.min(amount, 90 - duration - 4)),
    timeout: 15,
    bailout: 5,
    pipelining: 1,
    requests: [measuredRequest],
  });
  const result = await benchmarkInstance;
  Object.assign(failures, {
    errors: result.errors ?? 0,
    timeouts: result.timeouts ?? 0,
    mismatches: result.mismatches ?? 0,
  });
  const after = await healthCheck(baseUrl);
  if (!after.ok || healthFailure) throw new Error('Health monitor detected a database/API failure during or after the run.');
  let registrationIntegrity = null;
  if (['registration', 'login', 'mixed'].includes(scenario)) {
    const rows = await prisma.account.findMany({
      where: { normalizedUsername: { startsWith: usernamePrefix }, createdAt: { gte: runStartedAt } },
      select: { normalizedUsername: true, normalizedEmail: true },
    });
    const uniqueUsernames = new Set(rows.map((row) => row.normalizedUsername)).size;
    const uniqueEmails = new Set(rows.map((row) => row.normalizedEmail)).size;
    registrationIntegrity = {
      rowsBeforeCleanup: rows.length,
      uniqueNormalizedUsernames: uniqueUsernames,
      uniqueNormalizedEmails: uniqueEmails,
      noDuplicateNormalizedIdentifiers: rows.length === uniqueUsernames && rows.length === uniqueEmails,
    };
    if (!registrationIntegrity.noDuplicateNormalizedIdentifiers) {
      throw new Error('Registration benchmark found duplicate normalized identifiers.');
    }
  }

  console.log(JSON.stringify({
    scenario,
    mode: scenario.endsWith('-hit') ? 'redis_cache_hit' : scenario.endsWith('-miss') ? 'redis_cache_miss_then_database_lookup' : scenario === 'db-fallback' ? 'database_only_fallback' : 'api_workload',
    environment: { connections, durationSeconds: duration, requestedRatePerSecond: rate, maxRequests: amount, redis: redisStatus },
    measurements: {
      totalRequests: result.requests?.total ?? 0,
      successfulRequests: [...statusCounts].reduce((sum, [code, count]) => sum + (code < 400 ? count : 0), 0),
      failedRequests: failures.non2xx + failures.errors + failures.timeouts,
      requestsPerSecond: result.requests?.average ?? 0,
      latencyMs: {
        average: average(latencySamples),
        median: percentile(latencySamples, 0.5),
        p90: percentile(latencySamples, 0.9),
        p95: percentile(latencySamples, 0.95),
        p99: percentile(latencySamples, 0.99),
      },
      http4xx: failures.client4xx ?? 0,
      http5xx: failures.server5xx ?? 0,
      transportErrors: failures.errors,
      timeouts: failures.timeouts,
      statuses: Object.fromEntries(statusCounts),
      cacheBehavior: scenario.endsWith('-hit') ? 'one warm-up followed by repeated same key; verified in Redis' : scenario.endsWith('-miss') ? 'fresh unique key per request; Redis configured and healthy' : scenario === 'db-fallback' ? 'Redis unavailable; unique keys force indexed DB lookup' : 'not isolated by this scenario',
    },
    process: {
      elapsedMs: Date.now() - startedAt,
      cpuUserMs: Math.round((process.cpuUsage(cpuBefore).user) / 1000),
      cpuSystemMs: Math.round((process.cpuUsage(cpuBefore).system) / 1000),
      memoryRssBeforeBytes: memBefore.rss,
      memoryRssAfterBytes: process.memoryUsage().rss,
    },
    health: { before: before.status, after: after.status, unhealthyDuringRun: healthFailure },
    cleanup: { createdAccountsTracked: createdUserIds.size },
    registrationIntegrity,
    note: 'Local loopback; Node CPU/RSS include this benchmark process and API server. Small samples are directional, not capacity evidence.',
  }, null, 2));
} catch (error) {
  if (error.message === 'SKIP_REAL_REDIS_REQUIRED') {
    console.log(JSON.stringify({ scenario, status: 'not_measured', reason: 'A reachable, configured Redis server is required for a real cache hit/miss benchmark.', redis: await pingRedis() }, null, 2));
  } else {
    console.error(JSON.stringify({ scenario, status: 'failed_or_stopped', message: 'Benchmark failed or was stopped; no internal database details are included.' }));
    process.exitCode = 1;
  }
} finally {
  if (healthTimer) clearInterval(healthTimer);
  let cleanup = { deleted: 0, remaining: null };
  try {
    const where = { normalizedUsername: { startsWith: usernamePrefix }, createdAt: { gte: runStartedAt } };
    const result = await prisma.account.deleteMany({ where });
    const remaining = await prisma.account.count({ where });
    cleanup = { deleted: result.count, remaining };
  } catch (error) {
    console.error(JSON.stringify({ scenario, cleanup: 'failed', message: 'Temporary benchmark account cleanup could not be verified.' }));
    process.exitCode = 1;
  }
  console.log(JSON.stringify({ scenario, temporaryAccountCleanup: cleanup }));
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  await disconnectRedis();
  await prisma.$disconnect();
}
