# Scalability Design: Path Toward a 10-Billion-Account Challenge

“10 billion accounts” is a design challenge, not a measured capability. The repository implements a small account API and CockroachDB model. This document separates implemented behavior, recorded tests, mocked tests, proposed architecture, and unverified targets. No storage-capacity estimate is included because representative row/index measurements and a target CockroachDB deployment are not available.

## 1. Implemented functionality

- Express 5 serves username/email availability, registration, login, current-account lookup, and health endpoints.
- Prisma 7 uses CockroachDB through `@prisma/adapter-pg`.
- Availability checks normalize one identifier and query its unique normalized column with `findUnique`; the code selects only the account ID. It does not load all accounts into Node.js memory or issue an application-level full-table scan.
- CockroachDB has unique indexes on `normalizedUsername` and `normalizedEmail`. Registration inserts directly and lets those constraints arbitrate concurrent claims.
- Registration retries recognized serialization/deadlock codes up to three total attempts with bounded waits. Unique violations are returned as `409` and are not retried.
- Redis is an optional availability boolean cache with a 30-second default TTL. Cache miss, absence, or error falls back to CockroachDB. Successful registration attempts best-effort invalidation of both identifier keys.
- Global and login rate limits are implemented in-process. Safe API errors, request IDs, database/Redis health status, and bounded Redis connection/command settings are present.

The backend does not implement a dashboard analytics endpoint, persisted check history, or token revocation. It clears the current browser cookie through logout, but copied JWTs remain valid until expiry. The frontend dashboard displays the authenticated account and performs live availability checks using existing endpoints.

## 2. Functionality tested against actual infrastructure

The checked-in performance report records a CockroachDB-backed health check and integration/load runs against the configured database. It reports backend integration tests for validation, database uniqueness, registration races, authentication, rate limits, and database failure responses. The reported real registration race is bounded and verifies the database constraint behavior; it is not a high-volume concurrency or scale test.

The same report records short local loopback benchmark runs for database-only availability at 10 and 25 configured connections, and registration, login, and mixed workloads at 10 connections. The API and Autocannon client share one Node process; request rates were intentionally capped by the application limits. See [`performance-report.md`](performance-report.md) for the historical figures and limitations.

## 3. Functionality tested using mocks

Cache and health tests use controlled Redis mocks for cache hit/miss, TTL, invalidation, failure fallback/cooldown, and health response behavior. These tests exercise application logic; they do not prove compatibility, failover, throughput, or latency against a real Redis server. The historical benchmark environment reported Redis as `not_configured`, and no Redis hit/miss performance was measured.

## 4. Proposed production architecture

### Indexed lookup and memory behavior

Availability work is a point lookup by a normalized unique key. The application retrieves only the minimum field needed to determine whether the account exists. Node.js memory use therefore does not grow by loading the full account table for a check. Database indexes, query execution, client pools, and response data still consume resources and need workload-specific sizing; the current code does not prove a production memory budget.

### CockroachDB distribution and duplicate correctness

CockroachDB distributes key ranges and replicates ranges between nodes. A real deployment would need a selected cluster topology, region/node placement, replication policy, locality strategy, capacity plan, and recovery design. This repository configures none of those production choices. Adding nodes alone does not establish application capacity.

The normalized unique indexes must remain authoritative. Any future partitioning, regional routing, or sharding must preserve the required global identifier uniqueness, or explicitly change that product requirement. The current single insert plus database uniqueness handles simultaneous duplicate claims; availability checks and Redis do not reserve identifiers.

### Horizontally scaled API and connection pooling

Express processes could be replicated behind a TLS-terminating load balancer or gateway. The current rate limiter is per process, so each replica would maintain independent counters. A production design needs a shared/distributed rate-limit store and policies for shared IPs, abuse, and enumeration.

The Prisma PostgreSQL adapter uses its driver defaults in this project; no production pool size is configured or load-tested. A deployment must budget total connections across all API instances, database limits, autoscaling events, and restarts. Pool size and connection management should be measured against the chosen CockroachDB service and workload.

### Redis caching, TTL, fallback, and consistency

The implemented cache stores only normalized availability booleans. Entries expire after the configured TTL (30 seconds by default); Redis eviction or a missing key is treated as a cache miss. Redis connection/command failure falls back to CockroachDB. Redis is not the uniqueness authority.

Registration invalidation is best effort. If invalidation fails, an earlier cached value can remain until TTL expiry. An in-flight availability request can also read the pre-registration database state and populate an `available` value after successful registration invalidation. This race is not fixed in current code. It may temporarily make availability stale, but registration still hits CockroachDB and its unique constraints reject duplicates. A future deployment could evaluate shorter TTLs, reliable invalidation delivery, or versioned cache entries after measuring staleness and operating costs.

A production Redis design would also need authentication/TLS, service topology, memory and eviction policy, connection budgets, key-cardinality monitoring, failure alerts, and operational testing. The current local environment did not have a configured Redis URL.

### Failure handling and observability

The API returns safe availability failures when CockroachDB is unavailable; it does not report a database error as “available.” Redis failure leaves the database fallback path available. Registration maps recognized uniqueness and serialization outcomes to safe responses. The health endpoint reports application, database, and Redis state separately.

Current observability is limited to health, request IDs, and limited Redis warnings. Production work should add route latency/error metrics, database query and pool measures, cache hit/miss/timeout/fallback counters, rate-limit outcomes, saturation signals, traces that omit sensitive values, alerting, and runbooks. The repository has no backup schedule, restore rehearsal, RPO/RTO, or disaster recovery drill.

### Load and failure testing plan

Before making capacity claims, define a representative account dataset, workload mix, growth model, concurrency, duration, latency/error objectives, and abort criteria. Run the load generator separately from the API. Monitor CockroachDB and Redis resources, pool saturation, rate-limit outcomes, and service health. Test cache hit/miss/database fallback separately, registration races, unique and duplicate writes, failover, longer soak runs, and cache invalidation behavior. Preserve raw benchmark outputs and environment metadata.

## 5. Unverified scalability targets

- No 10-billion-row dataset or account-capacity test has been run.
- No production-like traffic, production topology, multi-region behavior, or failure-domain test has been measured.
- Real Redis integration and Redis performance have not been measured in the historical local benchmark environment.
- The 50- and 100-connection benchmark stages were not run; the recorded database-only runs used 10 and 25 connections.
- No throughput, storage capacity, or latency objective is established for production. The short local measurements are not service guarantees.

Do not infer “10 billion accounts” support from CockroachDB’s distributed design, unique indexes, or a small local benchmark. Capacity needs workload-specific measurement and operational validation on the intended deployment.

## Further reading

- [CockroachDB replication layer](https://www.cockroachlabs.com/docs/stable/architecture/replication-layer)
- [CockroachDB connection pooling](https://www.cockroachlabs.com/docs/stable/connection-pooling)
- [CockroachDB backup and restore](https://www.cockroachlabs.com/docs/stable/backup-and-restore-overview)
- [Project architecture](architecture.md)
- [Database schema](database-design.md)
- [Performance results](performance-report.md)
