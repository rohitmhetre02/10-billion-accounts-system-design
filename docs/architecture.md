# AccountCheck Architecture

This document separates the working local application paths from production-scale components that remain proposals. The React client, Express API, CockroachDB schema, optional Redis adapter, account registration, login cookie, and session restoration are implemented. No production deployment topology or 10-billion-account capacity has been demonstrated.

## High-level architecture

```mermaid
flowchart LR
    User[Browser user] --> React[React and Vite frontend]
    React -->|JSON API and credentialed requests| Express[Express 5 API]
    Express -->|health and indexed account queries| DB[(CockroachDB)]
    Express -. optional cache read and write .-> Redis[(Redis)]
    Redis -. cache miss or cache failure .-> Express
    Express -->|public account JSON and safe errors| React
```

The frontend talks directly to Express in the current local setup. There is no deployed CDN, API gateway, distributed rate limiter, or multi-region cluster in this repository.

## Username and email availability lifecycle

The same path is used for username and email, with different validation, normalization, cache namespaces, and unique database indexes.

```mermaid
sequenceDiagram
    actor Browser
    participant React
    participant API as Express API
    participant Redis
    participant DB as CockroachDB
    Browser->>React: Enter username or email
    React->>API: GET /availability/{username|email}
    API->>API: Trim, lowercase, validate
    API->>Redis: GET availability:{kind}:{normalized identifier}
    alt Cache hit
        Redis-->>API: 1 (available) or 0 (taken)
    else Cache miss, Redis absent, or Redis failure
        Redis-->>API: miss or unavailable
        API->>DB: findUnique on normalized identifier
        DB-->>API: account id or no row
        API->>Redis: SET boolean with configured TTL (when available)
    end
    API-->>React: 200 with normalized identifier and available boolean
    React-->>Browser: Show advisory availability result
```

`GET /api/v1/availability/username` accepts 3–30 ASCII letters, digits, and underscores. `GET /api/v1/availability/email` validates a standard email shape up to 254 characters. Both trim surrounding whitespace and lowercase; email plus-addressing and dots are preserved. The cache stores only booleans (`1` or `0`) for 30 seconds by default. When Redis misses, is unconfigured, or fails, the API falls back to an indexed CockroachDB query. If the database is unavailable, the API returns a safe `503`, not an availability answer.

## Registration lifecycle

```mermaid
sequenceDiagram
    actor Browser
    participant React
    participant API as Express API
    participant Validator as Zod validator
    participant Hash as bcrypt
    participant DB as CockroachDB
    participant Redis
    Browser->>React: Submit name, username, email, password
    React->>API: POST /auth/register
    API->>Validator: Validate fields and normalize identifiers
    Validator-->>API: Validated registration data
    API->>Hash: Hash password
    Hash-->>API: passwordHash
    API->>DB: INSERT account with normalized unique identifiers
    alt Unique identifier conflict
        DB-->>API: Unique constraint violation
        API-->>React: 409 conflict envelope
    else Insert succeeds
        DB-->>API: Public account fields
        API->>Redis: Best-effort delete username and email keys
        Redis-->>API: Invalidation result (failure does not undo insert)
        API-->>React: 201 public account; no login cookie
    end
    React-->>Browser: Show registration result and route to login
```

The server validates and normalizes input, hashes the password, and attempts an insert (with up to three total attempts for recognized serialization errors). The two unique indexes in CockroachDB arbitrate simultaneous registrations. If two requests insert the same normalized identifier, at most one insert can succeed; the other returns `409 Conflict`. Availability checks are only a user-interface hint. Cache invalidation follows a successful insert and is best effort; it does not decide uniqueness.

### Cache invalidation race

After a successful registration, the service attempts to delete the username and email cache keys. That invalidation is best effort. There is also an in-flight refill race: an availability request can miss Redis and read the pre-registration database state, then populate an `available` cache value after the registration has already deleted that key. The stale answer can remain until the configured TTL expires (30 seconds by default). This behavior is not fixed by the current implementation. It can affect advisory availability responses, but a later registration still reaches CockroachDB and the unique constraints prevent duplicate accounts.

## Login and protected request lifecycle

```mermaid
sequenceDiagram
    actor Browser
    participant React
    participant API as Express API
    participant DB as CockroachDB
    participant Hash as bcrypt
    participant Auth as Authentication middleware
    Browser->>React: Enter username/email and password
    React->>API: POST /auth/login
    API->>DB: Find account using normalized unique identifier
    DB-->>API: Account and passwordHash
    API->>Hash: Compare submitted password to hash
    Hash-->>API: Match / no match
    API-->>React: 200 public user + HttpOnly ac_session cookie
    React-->>Browser: Show authenticated view
    Browser->>React: Refresh or request current session
    React->>API: GET /auth/me (browser sends cookie)
    API->>Auth: Verify HS256, issuer, audience, expiry
    Auth->>DB: Load current account public fields
    DB-->>Auth: Current account or no row
    Auth-->>API: Authenticated account id
    API-->>React: 200 public user (or 401/503)
```

The JWT is signed with `JWT_SECRET`, has `accountcheck-api` issuer and `accountcheck-web` audience, includes a subject and `jti`, and expires according to `JWT_EXPIRES_IN`. The cookie is HttpOnly, `SameSite=Lax`, scoped to `/api/v1`, and Secure in production. Axios uses `withCredentials`. No token is returned in JSON or stored in browser storage. The token's `jti` is not currently revoked server-side.

`POST /api/v1/auth/logout` clears the browser cookie using the same path and security scope. It is idempotent and does not require a valid cookie. Clearing the cookie does not revoke a copied JWT; that token remains valid until expiry.

State-changing requests with an Origin must match the configured `FRONTEND_URL`; requests marked `Sec-Fetch-Site: cross-site` are rejected. No-Origin requests are allowed for non-browser clients. This is an Origin-based CSRF mitigation and not a CSRF token system. Express trust proxy uses `TRUST_PROXY_HOPS` with a safe default of `0`; the exact Render/Netlify hop count must be established in staging before changing it.

## Deployment view

This is a logical deployment diagram, not a claim that these services are already deployed. The frontend and backend are run locally in separate processes; the database connection is configured by environment; Redis is optional.

```mermaid
flowchart TB
    subgraph Client[Client device]
        Browser[Browser]
    end
    subgraph Web[Netlify frontend hosting target]
        Static[Built React frontend]
        Proxy[Same-origin /api proxy]
    end
    subgraph Service[Backend service target]
        API[Node.js Express instances]
        Limiter[Current per-process in-memory rate limiter]
        API --- Limiter
    end
    subgraph Data[Data services]
        DB[(CockroachDB cluster)]
        Redis[(Optional Redis service)]
    end
    Browser --> Static
    Browser -->|HTTPS + HttpOnly cookie| Proxy
    Proxy -->|HTTPS upstream| API
    API -->|Prisma 7 with PostgreSQL driver adapter| DB
    API -. optional cache operations .-> Redis
```

## Sources of truth

CockroachDB is the source of truth for account existence and identity uniqueness. Its unique indexes on `normalizedUsername` and `normalizedEmail` handle races that a pre-check cannot prevent. Redis is a disposable, short-lived read cache: entries can expire, be absent, or become unreachable. Redis failure therefore triggers a database fallback and cannot permit a duplicate account. The dashboard displays the authenticated account details returned by `/api/v1/auth/me`; it does not report account totals or recent availability activity.
