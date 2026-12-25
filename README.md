# AccountCheck — Signup Name Check

AccountCheck is a React signup and account service backed by an Express API, CockroachDB, and Prisma. It checks username and email availability, creates accounts with unique identifiers, authenticates users with a short-lived JWT in an HttpOnly cookie, and restores sessions from that cookie.

> **Challenge framing:** “10 billion accounts” is the design challenge, not a demonstrated system capacity. This repository contains a local implementation and small, controlled benchmarks. It has not been tested with 10 billion rows, production traffic, or a production deployment.

## Problem and approach

The challenge is to check whether a username or email is already taken without loading all accounts into application memory, while preventing simultaneous registrations from claiming the same normalized identifier. Availability is an advisory read; CockroachDB unique indexes make the final registration decision.

The implemented path normalizes identifiers, optionally checks a short-lived Redis boolean cache, and falls back to an indexed CockroachDB lookup. Registration writes directly to CockroachDB. If concurrent inserts conflict, the unique constraint rejects a duplicate and the API returns `409 Conflict`.

### Proposed solution for larger deployments

The design direction is to keep point lookups on normalized unique indexes, use CockroachDB range distribution/replication for persistent data, and add horizontally scaled API instances behind a deployment gateway. Redis can reduce repeated indexed reads, but must remain a disposable cache with database fallback. A real deployment would also require measured connection pools, distributed rate limiting, multi-region and failure testing, monitoring, and capacity planning. These are design directions; this repository does not demonstrate billion-account operation.

## Implemented features

- Zod-validated username and email availability endpoints with trim/lowercase normalization.
- Indexed database lookups by unique `normalizedUsername` and `normalizedEmail` fields.
- Optional Redis cache with a 30-second default TTL and CockroachDB fallback on cache misses or failures.
- Registration with bcrypt password hashing and database-enforced uniqueness.
- Bounded retries for recognized serialization failures during registration.
- Login using username or email, with an HS256 JWT issued in an HttpOnly `ac_session` cookie.
- `GET /api/v1/auth/me` for session restoration and public account details.
- `POST /api/v1/auth/logout` to clear the current browser's auth cookie.
- Health endpoint reporting application, CockroachDB, and Redis status separately.
- React Signup, Login, Dashboard, and System Info pages. Dashboard uses authenticated account details and the existing live username/email availability APIs; it does not show account totals or saved check history.

There is no dedicated dashboard analytics API, activity-history API, or server-side token-revocation store. Logout clears the current browser cookie; a copied JWT remains valid until expiry.

## Technology stack

- Frontend: React 18, Vite, Axios, React Router.
- Backend: Node.js ES modules, Express 5, Zod, Helmet, CORS, `express-rate-limit`.
- Database: CockroachDB using Prisma 7.10.1 and `@prisma/adapter-pg`.
- Optional cache: Redis using the `redis` Node client.
- Authentication: bcrypt and HS256 JWT in an HttpOnly cookie.
- Load tool: Autocannon 9.0.0.

## Architecture

```mermaid
flowchart LR
    Browser[Browser] --> React[React and Vite]
    React -->|JSON requests and credentials| API[Express 5 API]
    API -->|health and indexed account queries| DB[(CockroachDB)]
    API -. optional cache reads and writes .-> Redis[(Redis)]
    Redis -. miss or failure .-> API
    API -->|public account data and safe errors| React
```

The Redis cache is optional. CockroachDB remains the source of truth. The current local benchmark environment had no Redis URL configured, so Redis hit/miss performance was not measured. No deployed gateway, distributed rate limiter, multi-region topology, or production capacity configuration is included.

### Availability and registration correctness

The backend trims and lowercases identifiers, validates them, and looks up one normalized value using a unique index. It does not read all account rows into Node.js memory. Redis may serve a cached boolean; a miss or cache failure falls back to the database. Availability does not reserve a name. The account insert is protected by database uniqueness, so simultaneous duplicate registrations cannot both create the same normalized identifier.

After a successful insert, the service attempts best-effort deletion of both Redis keys. A cache invalidation failure, or an in-flight availability request that fills a key after invalidation, can leave a stale availability response until its TTL expires. This can affect the advisory answer, not database uniqueness or registration correctness.

### Database design

The `accounts` table has a UUID primary key; full name, username, normalized username, email, normalized email, password hash, and creation/update timestamps. Normalized username and email each have a unique index. Availability lookups use those indexes rather than a table scan. The schema also has a `createdAt` index. CockroachDB is the persistent source of truth; this repository does not configure or validate a production cluster topology.

### Authentication

Login normalizes the username/email identifier, compares the submitted password with its bcrypt hash, and sets a signed JWT in the HttpOnly cookie. Axios sends credentials; `/auth/me` verifies the cookie and reads public account fields from CockroachDB. The frontend does not store passwords or JWTs in localStorage or sessionStorage.

## Project structure

```text
.
├── account-check/       React and Vite frontend
├── backend/             Express API, Prisma schema/migrations, tests, benchmark
├── docs/                API, architecture, database, security, scale, performance docs
└── README.md            Project overview and setup
```

## Local setup

### Prerequisites

- Node.js `>=20.19.0` and npm.
- Node.js `22.22.0` is pinned in `.node-version` for the frontend and backend; this is in Prisma 7's supported Node 22 range.
- A CockroachDB URL with the TLS options required by your database service.
- Redis is optional. Without a reachable configured Redis server, availability uses CockroachDB directly.

### Backend

From the project root in PowerShell:

```powershell
cd backend
Copy-Item .env.example .env
```

Edit `backend/.env` locally. Set `DATABASE_URL`, a random `JWT_SECRET` with at least 32 characters, and `FRONTEND_URL=http://localhost:5173`. Keep secrets out of source control and terminal transcripts. `REDIS_URL` is optional; `.env.example` contains placeholders only.

```powershell
npm install
npm run prisma:generate
npm run prisma:validate
npm run prisma:migrate:deploy
npm run dev
```

Apply migrations only to the intended database. Do not use `prisma migrate reset` against data you need to keep. See [backend setup and API instructions](backend/README.md).

### Frontend

In another PowerShell window, from the project root:

```powershell
cd account-check
Copy-Item .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. `VITE_API_BASE_URL` defaults to `http://localhost:5000/api/v1`. The backend `FRONTEND_URL` must match the frontend origin exactly for credentialed CORS. Run `npm run build` in `account-check` for a production build.

## Production deployment configuration

The proposed service URLs are `accountcheck-api.onrender.com` and `accountcheck-app.netlify.app`; verify availability and update the proxy target if the assigned URLs differ.

### Render backend

- Root directory: `backend`
- Build command: `npm ci && npm run prisma:generate`
- Start command: `npm start`
- Health check path: `/api/v1/health`
- Set `NODE_ENV=production`, the canonical Netlify origin in `FRONTEND_URL`, CockroachDB `DATABASE_URL`, and `JWT_SECRET`. Add `REDIS_URL` only after Upstash is configured. Render supplies `PORT`.
- Run `npm run prisma:migrate:deploy` only after verifying the target CockroachDB and migration state. Render pre-deploy commands require a paid web service; otherwise use a controlled release step.
- `TRUST_PROXY_HOPS` defaults to `0`. Verify the actual Netlify/Render proxy chain before setting a positive count; do not guess or trust arbitrary forwarded headers.

### Netlify frontend

- Base directory: `account-check`
- Build command: `npm ci && npm run build`
- Publish directory: `dist`
- Set `VITE_API_BASE_URL=/api/v1` in Netlify's build environment.
- `account-check/public/_redirects` proxies `/api/*` to the proposed Render service before applying the SPA fallback. Update the Render hostname there if the assigned URL differs.

The same-origin proxy keeps browser API requests under the Netlify origin, fitting the current HttpOnly, Secure-in-production, SameSite=Lax cookie. Cookie forwarding and session restoration still need verification after deployment. The backend checks Origin on state-changing requests; this is not a CSRF token system. See [the security review](docs/security-review.md).

### Health check

With the API running, check `http://localhost:5000/api/v1/health`. A healthy database returns HTTP 200. Redis may report `up`, `down`, or `not_configured`; a Redis-only failure does not mark the API unhealthy because the database fallback remains available. A database failure returns HTTP 503.

## Tests and benchmarks

Run backend integration tests from `backend` with a non-production database configured. Suites create temporary uniquely named accounts and clean them up:

```powershell
npm test
npm run test:cache
npm run prisma:validate
```

Cache and health tests use controlled Redis mocks; they are not real Redis integration or performance tests. Build the frontend from `account-check` with `npm run build`.

The benchmark runner supports bounded local scenarios. For example, from `backend`:

```powershell
npm run benchmark -- db-fallback 10 3 5
npm run benchmark -- registration 10 3 3
```

Arguments are scenario, connection count, duration in seconds, and requested requests per second. The runner allows 10, 25, 50, or 100 connections, 1–30 seconds, and 1–10 requests per second. It does not raise the API rate limits. Real Redis hit/miss scenarios require a reachable Redis server; otherwise they report `not_measured`.

### Historical performance snapshot

Autocannon 9.0.0 was run on local loopback with CockroachDB health checks up and Redis unconfigured. Database-only username availability measured 15 requests at each of 10 and 25 connections, both rate-capped at 5 requests/second. The 10-connection sample had an 84.98 ms median and 747.59 ms p95. Registration measured six successful requests at 2 requests/second, with a 1,043.18 ms median and 1,865.97 ms p95. These small results are directional only: they do not demonstrate guaranteed millisecond responses or 10-billion-account capacity. The raw benchmark output files are not retained in the repository. See [the full report](docs/performance-report.md).

## Limitations and future work

- No 10-billion-row, production traffic, production deployment, or multi-region test has been completed.
- Real Redis integration and Redis hit/miss performance were not measured in the recorded benchmark environment.
- The global and login rate limits are in-process and do not coordinate across backend instances.
- Logout clears the current browser cookie, but server-side revocation is not implemented and a copied JWT remains valid until expiry.
- The dashboard has account details and live checks but no analytics or persisted availability history API.
- The Netlify/Render same-origin proxy, cookie forwarding, and proxy hop count for rate-limit client IPs have not been deployment-tested.
- An Origin check protects state-changing browser requests, but there is no CSRF token mechanism for future authenticated writes.
- Production HTTPS, monitoring, backup/restore, and disaster recovery have not been validated.
- A production scale design would need measured CockroachDB topology and capacity, pool sizing, distributed abuse controls, Redis operations, observability, and load/failure tests with separate load generators.

## Detailed documentation

- [API contract](docs/API_CONTRACT.md)
- [Architecture and request lifecycles](docs/architecture.md)
- [Database design](docs/database-design.md)
- [Scalability design](docs/scalability-design.md)
- [Security review](docs/security-review.md)
- [Performance report](docs/performance-report.md)
- [Backend setup and commands](backend/README.md)
- [Frontend setup and behavior](account-check/README.md)

## AI Development History

The [i-history](ai-history/index.html) folder contains the supplied ChatGPT and Gemini project conversation archives and an index. The complete Codex conversation export was not available in the project context; [codex-history.html](ai-history/codex-history.html) records this missing history rather than reconstructing unavailable messages. The archives are for project provenance and do not alter application behavior.

