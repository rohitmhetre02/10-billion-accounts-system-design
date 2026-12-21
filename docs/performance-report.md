# AccountCheck Performance Benchmark Report

**Run date:** 2026-12-22 (local environment date)  
**Tool:** Autocannon 9.0.0  
**Scope:** local Express API process with CockroachDB reached through the configured application connection. The benchmark client and API run in the same Node process over loopback.

**Artifact note:** the original raw Autocannon output files are not currently retained in this repository. The table and observations below are the recorded historical results; they cannot be independently recomputed from raw per-run artifacts here. Preserve the runner's JSON output, command arguments, environment metadata, and run logs for future measurements. No measured values have been changed for this documentation update.

## Environment

- Windows on an ASUS VivoBook X515EA.
- Intel Core i3-1115G4, 3.00 GHz; 8,269,709,312 bytes of installed RAM (about 7.7 GiB).
- Node.js v22.13.0; npm 11.7.0.
- CockroachDB responded to the API health query before, during, and after each selected run. The exact database provider, region, tier, and connection-pool limits are not included here because they are not known from safe application configuration inspection.
- `REDIS_URL` is not configured. Health consistently reported `redis: not_configured`. No real Redis server was available, and no Redis performance numbers are reported.
- The account-table row count/dataset size at benchmark time was not recorded, so these runs do not characterize lookup performance at a specified dataset size.

## Method

The benchmark runner starts the real Express application on an ephemeral `127.0.0.1` port, verifies the health endpoint, and polls it during the run. Runs used a 3-second duration and a maximum requested rate of 5 requests/second (3 requests/second for registration, login, and mixed workloads). The database-only fallback was run with 10 and 25 configured connections, sequentially. Registration and mixed workloads used generated `bench...` identifiers with the `.invalid` email domain. Cleanup was constrained by the invocation's random username prefix and start time, then verified with a zero-row follow-up query.

The existing API limits remain active. Each benchmark uses a fresh app process; the global limit was not raised and the login limit was not changed. The runner reserves request headroom for health polling and stops after five errors or if health fails. Availability hit/miss scenarios require a reachable Redis instance; they report `not_measured` without one.

Latency values below are milliseconds measured from the benchmark client's request setup to its response callback. Throughput comes from Autocannon. For these small samples, nearest-rank p90/p95/p99 often resolve to the same highest observation; these percentiles are low-confidence and should not be treated as service-level objectives.

## Results

| Scenario | Connections | Requests (success/fail) | Requests/s | Avg | Median | p90 | p95 | p99 | HTTP 4xx / 5xx |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Username DB-only fallback, unique key | 10 | 15 (15/0) | 5.00 | 302.63 | 84.98 | 745.68 | 747.59 | 747.59 | 0 / 0 |
| Username DB-only fallback, unique key | 25 | 15 (15/0) | 5.00 | 344.28 | 71.94 | 985.40 | 987.46 | 987.46 | 0 / 0 |
| Registration, unique generated accounts | 10 | 6 (6/0) | 2.00 | 1390.55 | 1043.18 | 1865.97 | 1865.97 | 1865.97 | 0 / 0 |
| Login, valid generated fixture | 10 | 9 (9/0) | 4.50 | 928.00 | 842.66 | 1356.81 | 1356.81 | 1356.81 | 0 / 0 |
| Mixed username availability and registration | 10 | 8 (8/0) | 2.67 | 421.64 | 140.34 | 1098.75 | 1098.75 | 1098.75 | 0 / 0 |

The mixed run returned seven HTTP 200 availability responses and one HTTP 201 registration response. It created one temporary account, found one row with unique normalized username and email, then deleted it and verified none remained. The registration run returned six HTTP 201 responses, found six rows with unique normalized usernames and emails, then deleted all six and verified none remained. The login fixture was also deleted and verified absent. The fallback runs created no accounts.

## Redis scenarios

| Scenario | Result |
|---|---|
| Username cache hit | Not measured: Redis not configured |
| Username cache miss with database lookup | Not measured: Redis not configured |
| Email cache hit | Not measured: Redis not configured |
| Email cache miss with database lookup | Not measured: Redis not configured |
| Database-only fallback | Measured above; Redis was not configured |

The existing cache tests use controlled mocks; they verify cache logic and fallback behavior but do not measure Redis performance. Therefore this report cannot quantify cache-hit latency savings, database reads avoided, or whether Redis improves throughput. A future comparison needs a reachable Redis service and otherwise identical hit, miss, and fallback runs.

## Resource and health observations

The health endpoint reported the application and database up before and after each completed run, and polling did not detect an unhealthy interval. No HTTP 4xx/5xx responses, transport errors, or timeouts occurred in the successful benchmark runs. Redis remained `not_configured`.

For the final 10-connection registration run, the combined benchmark/API Node process reported about 8.31 seconds of user plus system CPU time over a 4.55-second process interval. RSS was about 137.5 MB before and 173.2 MB after. These are process-wide figures that include Autocannon, application startup, API work, and Prisma; they are not isolated backend CPU or peak memory measurements. The CPU total can exceed elapsed wall time in this runtime. The login run also spent substantial CPU time, consistent with bcrypt work, but a larger controlled test would be needed to profile it.

## Analysis and limits

- The lowest observed median was the 10-connection database-only availability run (84.98 ms). Registration had the highest median (1,043.18 ms) and p95/p99 (1,865.97 ms) in the final selected samples; login was also slow at an 842.66 ms median. These short runs do not isolate bcrypt time from database and local-process overhead.
- Moving from 10 to 25 configured connections at the same 5 requests/second did not increase throughput because the request rate was capped. Tail latency varied upward at 25 connections, but 15 requests per run are too few to attribute that difference to a CockroachDB bottleneck.
- The measurements are local-loopback, short, and low-volume. The remote database configuration is not characterized, and the load generator shares a process with the API. These results do not establish production capacity or support for 10 billion accounts.
- No Redis-versus-database performance conclusion is possible without real Redis measurements. Do not use mocked cache timings as a substitute.
- The 50- and 100-connection stages were not run. The controlled 10- and 25-connection database-only runs remained healthy, but additional load would require a larger and more representative setup with rate-limit and database budgets agreed in advance.

## Verification

- Backend integration suite: **78 passed, 0 failed** (`npm test`).
- Cache and health suite: **14 passed, 0 failed** (`npm run test:cache`); these tests include mocks and are not real Redis integration measurements.
- Frontend production build: **passed** (`npm run build` in `account-check`).
- Benchmark scenarios executed: database-only fallback at 10 and 25 connections; registration, valid login, and mixed workload at 10 connections.
- Final benchmark command smoke check: one database-only request at 10 connections/1 request per second completed with HTTP 200 in 237.69 ms; this one-request check is not included in comparative results.
- Real Redis hit/miss scenarios: **not run** because Redis was not configured.

## Run adjustments

During runner tuning, an initial registration attempt using a 3-second per-request timeout aborted after creating 19 temporary rows; teardown deleted all 19 and verified zero remained. The request timeout was raised to 15 seconds for bcrypt-backed workloads. A separate fixed-request-count experiment also aborted before creating rows, so it was removed; the reported registration measurement uses the final duration-based run. No benchmark data from these aborted attempts is included in the results table.
