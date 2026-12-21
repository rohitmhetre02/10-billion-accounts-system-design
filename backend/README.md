# AccountCheck backend foundation

Express API for AccountCheck, using JavaScript ES modules and Prisma ORM with CockroachDB. The implemented API includes health, optional cached username/email availability, registration, login, authenticated current-account lookup, and cookie-clearing logout. The React frontend has a Dashboard page that uses `/auth/me` and the availability endpoints; there is no dedicated dashboard analytics or activity-history API. Server-side revocation of copied JWTs is not implemented.

## Prerequisites

- Node.js 22.22.0 (pinned by `.node-version`; Prisma 7 supports Node.js 22.12+ on the 22.x line)
- npm
- CockroachDB URL for Prisma schema validation/migrations and later API database work

## Install

From this directory:

```sh
npm install
npm run prisma:generate
```

Prisma ORM 7 uses `prisma.config.ts` for the connection URL and the `@prisma/adapter-pg` driver adapter for CockroachDB. The generated client is written to `generated/prisma/` and is ignored by Git.

## Environment setup

Copy `.env.example` to `.env` and replace every placeholder with local configuration. Never commit `.env` or put actual credentials in source files.

Required values are `FRONTEND_URL`, `DATABASE_URL`, and `JWT_SECRET`. Other values are optional or have defaults:

- `PORT`: HTTP port (default 5000)
- `TRUST_PROXY_HOPS`: number of explicitly trusted reverse-proxy hops, integer 0–5 (default `0`; verify the deployed Render/Netlify chain before setting above 0)
- `NODE_ENV`: `development`, `test`, or `production` (default `development`)
- `FRONTEND_URL`: exact allowed frontend origin, normally `http://localhost:5173`
- `DATABASE_URL`: CockroachDB PostgreSQL-compatible connection URL
- `REDIS_URL`: optional Redis URL (`redis://localhost:6379` for local development; omit it to disable Redis)
- `REDIS_AVAILABILITY_TTL_SECONDS`: availability cache lifetime, default `30`, range 1–3600
- `REDIS_CONNECT_TIMEOUT_MS`: socket connect timeout, default `1000`
- `REDIS_COMMAND_TIMEOUT_MS`: Redis command timeout, default `750`
- `JWT_SECRET`: at least 32 characters of random secret material
- `JWT_EXPIRES_IN`: JWT lifetime string, default `15m`
- `BCRYPT_SALT_ROUNDS`: bcrypt work factor from 10 to 15, default `12`

The API validates environment settings before startup. `TRUST_PROXY_HOPS=0` means Express does not use forwarded client IP headers. Do not increase it until the exact Render/Netlify proxy chain is verified in staging; incorrect trust can allow spoofed forwarded addresses or mis-key rate limits. Redis is optional and Redis connection failure does not stop the API. The Redis connection attempt is asynchronous and bounded; reconnects are capped, and a failed connection attempt has a five-second retry cooldown. Redis command failures open a one-second cache cooldown to avoid repeating timeouts on every request. The database is checked by the health endpoint; startup alone does not claim CockroachDB is reachable. Prisma commands use `DATABASE_URL` from `.env` through Prisma 7's config file.

`JWT_SECRET` must be at least 32 characters and is never returned or logged. `JWT_EXPIRES_IN` accepts integer durations in seconds, minutes, hours, days, or weeks (for example `15m`).

## Database configuration

Set `DATABASE_URL` to the CockroachDB-provided URL, including its TLS parameters and CA certificate settings where required. Avoid copying a production URL into shell history or source control. Validate the schema with:

```sh
npm run prisma:validate
npm run prisma:generate
```

Apply the checked-in migration to the CockroachDB database configured by `DATABASE_URL`:

```sh
npm run prisma:migrate:deploy
```

Avoid `prisma migrate reset`; it drops database data. The first `migrate dev` attempt against the configured CockroachDB found a built-in `crdb_internal_region` enum drift and stopped with a reset suggestion. No reset was run. The initial migration was generated from the Prisma schema, inspected as additive DDL, and applied with `migrate deploy`. CockroachDB 26.1+ creates tables with `schema_locked = true`; this migration temporarily unlocks the new accounts table around index creation and restores the lock afterward.

The model stores trimmed display fields and separately stores canonical identifiers. Username and email are trimmed and lowercased before insertion; `normalizedUsername` and `normalizedEmail` have database unique constraints, making them authoritative in concurrent registration flows. Password storage is represented only by `passwordHash`; application code must hash with bcrypt and must never persist plaintext.

## Start the backend

With `.env` configured:

```sh
npm run dev
```

The Prisma 7 `prisma-client` generator emits TypeScript source. The API source remains JavaScript ES modules; `tsx` loads the generated client at runtime.

## Render production settings

For a Render Node web service connected to the repository, configure:

- Root directory: `backend`
- Node version: `22.22.0` (also recorded in `backend/.node-version`)
- Build command: `npm ci && npm run prisma:generate`
- Start command: `npm start`
- Health check path: `/api/v1/health`
- Environment variables: `NODE_ENV=production`, `FRONTEND_URL` set to the canonical Netlify site origin, `DATABASE_URL`, `JWT_SECRET`, and `REDIS_URL` when using Upstash. Render supplies `PORT`. Optional backend settings use documented defaults.

Prisma config reads `DATABASE_URL` while loading, so it must be available during client generation as well as runtime. Do not omit development dependencies from the build because the Prisma CLI is in `devDependencies`. The server binds to `0.0.0.0` and the environment port.

Run `npm run prisma:migrate:deploy` only after confirming the target CockroachDB and its existing migration state. Use Render's paid-plan pre-deploy command when available; otherwise use a controlled one-time release operation. Do not put a migration into a command that may run against an unverified database, and never use `migrate reset` for deployment.

### Netlify same-origin API proxy

The frontend production build should set `VITE_API_BASE_URL=/api/v1`. Add the following to `account-check/public/_redirects`, replacing the Render hostname if its assigned URL differs:

```text
/api/* https://accountcheck-api.onrender.com/api/:splat 200
/* /index.html 200
```

Keep the API proxy rule before the SPA fallback so API errors and responses are not rewritten to `index.html`. Vite copies the `public` file into `dist`; verify `_redirects` exists in the Netlify publish output. Local development continues to use `http://localhost:5000/api/v1` from `account-check/.env`.

### Start Redis locally

Redis is optional. To run a local disposable Redis instance with Docker:

```powershell
docker run --name accountcheck-redis -p 127.0.0.1:6379:6379 -d redis:7-alpine
```

Set `REDIS_URL=redis://localhost:6379` in `backend/.env`, then restart the API. Stop the container with `docker stop accountcheck-redis`; remove it with `docker rm accountcheck-redis` when no longer needed. Do not use the example URL for production; configure a managed Redis URL with TLS and credentials.

If Redis is omitted or unavailable, availability requests continue through indexed CockroachDB lookups.

Redis reduces repeated indexed database reads for short-lived availability queries. It stores only normalized availability booleans, never credentials or account records. The database remains the source of truth: cache misses and failures query CockroachDB, successful registration deletes both identifier keys, and the account table's unique constraints alone decide whether registration succeeds. This cache is not a claim of 10-billion-account capacity.

For production-style startup:

```sh
npm start
```

## Test the health endpoint

Once the server is running:

```sh
curl http://localhost:5000/api/v1/health
```

Example body when Redis is connected:

```json
{
  "success": true,
  "message": "AccountCheck API is running",
  "status": { "application": "up", "database": "up", "redis": "up" }
}
```

The health response checks CockroachDB with `SELECT 1` and checks Redis with `PING`. Redis status is `up`, `down`, or `not_configured`. A Redis-only outage returns HTTP 200 with the database fallback message. A database outage returns HTTP 503 while reporting `application: "up"`; no connection details are included.

## Username availability API

Check a username against CockroachDB:

```http
GET /api/v1/availability/username?username=rohit_dev
```

The API trims surrounding whitespace, lowercases the value, then validates 3–30 ASCII letters, numbers, or underscores.

The service first checks `availability:username:<normalizedUsername>` in Redis. It stores `1` for available and `0` for taken with `REDIS_AVAILABILITY_TTL_SECONDS`. A miss or Redis error falls back to the indexed CockroachDB lookup. The JSON response is unchanged.

Available response (`200`):

```json
{
  "success": true,
  "data": {
    "username": "rohit_dev",
    "available": true
  }
}
```

Taken response (`200`):

```json
{
  "success": true,
  "data": {
    "username": "admin",
    "available": false
  }
}
```

Missing or invalid input returns `400` with a safe `VALIDATION_ERROR` response. A temporary database failure returns `503` and never reports the name as available. The global `/api/v1` rate limit is 100 requests per IP per 15 minutes. Availability is advisory; registration still relies on CockroachDB uniqueness constraints.

Example with curl:

```sh
curl --get 'http://localhost:5000/api/v1/availability/username' --data-urlencode 'username=rohit_dev'
```

The React Axios service unwraps the backend's `data` envelope and continues to display availability as advisory; registration is always checked by CockroachDB.

Run all availability and registration integration checks against the configured CockroachDB:

```sh
npm test
```

The suites create uniquely named temporary accounts, check API behavior over HTTP, and delete created rows in teardown. They exercise validation, safe database failures, uniqueness, and simultaneous duplicate submissions. Do not point these integration tests at a production database.

## Controlled performance benchmark

Autocannon 9 is installed as a development dependency. The benchmark starts the Express app on a loopback ephemeral port, verifies `/api/v1/health` before and after the run, and polls health during the run. It uses no more than 10 requests/second and reserves room under the existing global API limit. Login is capped below its separate 10-request limit. Benchmark cleanup is restricted to this run's randomly generated username prefix and accounts created at or after this run started; a follow-up count verifies cleanup.

Run one isolated scenario at a time from `backend`:

```sh
npm run benchmark -- db-fallback 10 3 5
npm run benchmark -- username-hit 10 3 5
```

Pass scenario, connections, duration seconds, and rate as positional values (defaults: 10, 3, 5). Scenarios: `username-hit`, `username-miss`, `email-hit`, `email-miss`, `registration`, `login`, `mixed`, and `db-fallback`. Supported connection stages are 10, 25, 50, and 100. Duration is 1–30 seconds; requested rate is 1–10 requests/second. Every scenario starts in a fresh process invocation, so the in-memory limiter is not reset or weakened. Real Redis hit/miss scenarios require `REDIS_URL` and a reachable Redis server; otherwise the tool prints `not_measured`. `db-fallback` refuses to run if Redis responds to PING.

This is a local loopback measurement. CPU and RSS include both the benchmark client and API server because they run in one Node process. Small request samples and shared CockroachDB infrastructure make the results directional only. See [the measured report](../docs/performance-report.md) for the exact runs and limitations.

## Email availability API

Check an email address against CockroachDB:

```http
GET /api/v1/availability/email?email=rohit%40gmail.com
```

The API trims surrounding whitespace and lowercases the full address. It validates standard email syntax and a maximum of 254 characters. It preserves plus-addresses and dots, and applies no provider-specific email rewriting.

The service first checks `availability:email:<normalizedEmail>` in Redis, using the same `1`/`0` values and configured TTL. A miss or Redis error falls back to the indexed CockroachDB lookup. The JSON response is unchanged.

Available response (`200`):

```json
{
  "success": true,
  "data": {
    "email": "rohit@gmail.com",
    "available": true
  }
}
```

Taken response (`200`):

```json
{
  "success": true,
  "data": {
    "email": "rohit@gmail.com",
    "available": false
  }
}
```

Missing or invalid input returns `400` with a safe `VALIDATION_ERROR` response. A temporary database failure returns `503`; internal database details are not returned. The global `/api/v1` limit is 100 requests per IP per 15 minutes.

Example with curl:

```sh
curl --get 'http://localhost:5000/api/v1/availability/email' --data-urlencode 'email=Rohit@Example.com'
```

The endpoint responds with the canonical value `rohit@example.com`; the React service unwraps the existing response envelope.

## Login and JWT session

Login by normalized username or email:

```http
POST /api/v1/auth/login
Content-Type: application/json
```

Request:

```json
{
  "identifier": "rohit_dev",
  "password": "SecurePassword123"
}
```

Success returns HTTP `200` and the public user fields. The JWT is not returned in JSON; the server sets it in the `ac_session` cookie. The signed HS256 token contains only the account ID as `sub` plus `iss`, `aud`, `iat`, `exp`, and `jti` claims. `JWT_EXPIRES_IN` controls both token and cookie lifetime and defaults to 15 minutes. The cookie is HttpOnly, SameSite=Lax, scoped to `/api/v1`, and Secure in production. Unknown account and incorrect password return the same generic HTTP `401` response. Login is additionally limited to 10 requests per IP per 15 minutes.

To restore the session, request:

```http
GET /api/v1/auth/me
```

Send the `ac_session` cookie returned by login. Browsers manage the HttpOnly cookie automatically; Postman stores it in its cookie jar for the same host. `/auth/me` verifies the token and fetches the account using the verified subject, returning only `id`, `fullName`, `username`, `email`, and `createdAt`. Missing, invalid, or expired cookies return HTTP `401`. Database outages return a safe `503` response.

Postman sequence:

1. Send `POST http://localhost:5000/api/v1/auth/login` with the JSON body above.
2. Confirm the response is `200`; the token is in the `Set-Cookie` response header, not in JSON.
3. Send `GET http://localhost:5000/api/v1/auth/me` to the same host. Postman should send its stored cookie. If needed, add a `Cookie` header with `ac_session=<token>`; keep the value private.

Login is limited to 10 requests per IP per 15 minutes, and the global API limit is 100 requests per IP per 15 minutes.

### Logout

```http
POST /api/v1/auth/logout
```

Logout requires no body or valid cookie. It clears the `ac_session` cookie using the original `/api/v1` path, `HttpOnly`, `SameSite=Lax`, and production `Secure` attributes, and returns HTTP 200 with `{ "success": true, "message": "Signed out successfully" }`. The operation is safe to repeat. Clearing this browser cookie does not revoke a copied JWT; it remains valid until expiry. Server-side token revocation is not implemented.

For state-changing requests, a supplied Origin must match `FRONTEND_URL`; requests marked `Sec-Fetch-Site: cross-site` are rejected. Requests without Origin are allowed for non-browser clients. This Origin check is not a replacement for a CSRF token policy if authenticated state-changing routes are added.

## User registration API

Create an account:

```http
POST /api/v1/auth/register
Content-Type: application/json
```

Request:

```json
{
  "fullName": "Rohit Mhetre",
  "username": "rohit_dev",
  "email": "rohit@example.com",
  "password": "SecurePassword123"
}
```

The API trims the full name, normalizes username/email through the shared identifier utility, validates all fields with shared Zod identifier schemas, hashes the password with bcrypt, then inserts directly into CockroachDB. The configurable `BCRYPT_SALT_ROUNDS` defaults to 12. Passwords must have at least 8 characters and no more than 72 UTF-8 bytes. The database unique indexes, not availability checks, protect normalized username/email uniqueness.

Created response (`201`):

```json
{
  "success": true,
  "message": "Account registered successfully",
  "data": {
    "user": {
      "id": "generated-id",
      "fullName": "Rohit Mhetre",
      "username": "rohit_dev",
      "email": "rohit@example.com",
      "createdAt": "2026-12-22T12:00:00.000Z"
    }
  }
}
```

Invalid or missing fields return `400` with `VALIDATION_ERROR`. Duplicate normalized usernames return `409 USERNAME_TAKEN`; duplicate normalized emails return `409 EMAIL_TAKEN`. CockroachDB unique indexes are authoritative. The service retries only recognized serialization/deadlock codes (`P2034`, `40001`, `40P01`), up to three total create attempts, with 20 ms and 40 ms waits. Unique violations return `409` immediately and are not retried. Exhausted serialization retries and database connection failures return safe `503` responses; unexpected database errors return generic `500`. Registration does not issue a JWT or session cookie.

Example with curl:

```sh
curl --request POST 'http://localhost:5000/api/v1/auth/register' \
  --header 'Content-Type: application/json' \
  --data '{"fullName":"Rohit Mhetre","username":"rohit_dev","email":"rohit@example.com","password":"SecurePassword123"}'
```

## Reliability and concurrency tests

Run the full suite with `npm test`. `npm run test:concurrency` runs bounded HTTP races against the configured real CockroachDB; it covers five competing requests for shared username/email values, case variants, a ten-request batch of unique registrations, username/email availability-to-registration races, and five real simultaneous logins. Temporary successful accounts are tracked by ID and deleted in teardown. Do not run the integration suite against production data.

`npm run test:cache` exercises cache hits/misses, both cached values, casing normalization, TTL expiry, invalidation after successful insertion, cache failure fallback/cooldown, and health behavior using a controlled Redis mock. `npm run test:reliability` includes these mocked cache/failure tests plus JWT/login reliability against the integration database and rate limits. The registration service retries recognized `P2034`, `40001`, and `40P01` errors at most three times with 20 ms and 40 ms waits. Other errors are not retried; unique violations map immediately to `409`. Rate limits are 100 requests per IP per 15 minutes globally and 10 login attempts per IP per 15 minutes.

The real database tests verify exactly one account for competing normalized identifiers, successful unique writes, required fields, normalized values, bcrypt hash format, and public response filtering. The current environment has no Redis server or Docker binary, so Redis integration behavior is tested with a controlled mock, not a real Redis instance. Failure injection uses mocked Redis/Prisma clients; it does not interrupt or corrupt CockroachDB. The concurrency batch is intentionally limited to ten unique requests and is not a load test.
