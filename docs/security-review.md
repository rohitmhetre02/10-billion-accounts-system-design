# Security Review

This is a repository-level review of implemented controls, not a penetration test, formal audit, or production deployment assessment. Controls marked “implemented” are supported by source/configuration and test behavior; external infrastructure and production settings have not been independently audited.

## Implemented controls

### Passwords

- Registration uses bcrypt through the backend; the configured work factor defaults to 12 and is constrained to 10–15.
- Passwords are not trimmed or normalized and are limited to 72 UTF-8 bytes for bcrypt compatibility.
- The database stores `passwordHash`; public response selections omit it. Login compares the submitted value with bcrypt.
- Backend tests verify stored hash format and that password/hash fields are not returned.

### JWT and session cookie

- JWTs use HS256 with `JWT_SECRET` from validated environment configuration, a subject, unique `jti`, expiry, issuer, and audience.
- Verification restricts algorithm, issuer, and audience. `JWT_EXPIRES_IN` defaults to 15 minutes.
- The login cookie is `ac_session`, `HttpOnly`, `SameSite=Lax`, scoped to `/api/v1`, and `Secure` when `NODE_ENV=production`.
- Axios uses credentials. JavaScript does not read the token and the frontend does not store passwords or JWTs in localStorage/sessionStorage.
- `/auth/me` verifies the cookie and reloads public user data from CockroachDB.

### CORS and HTTP headers

- CORS uses the exact configured `FRONTEND_URL` and enables credentials; it does not use wildcard origins with credentials.
- State-changing methods reject a supplied browser Origin unless it exactly matches the configured frontend origin, and reject requests marked `Sec-Fetch-Site: cross-site`. Requests without Origin are allowed for non-browser clients. This is an Origin-based CSRF mitigation, not authentication; CORS alone is not treated as CSRF protection.
- Helmet is enabled and Express hides the `X-Powered-By` header.
- Request bodies have a 32 KB limit and strict JSON parsing.

### Rate limiting

- The API applies an in-process limit of 100 requests per IP per 15 minutes; login has an additional limit of 10 per IP per 15 minutes.
- Express trust proxy is explicitly set from `TRUST_PROXY_HOPS` (integer 0–5, default 0). Zero does not trust forwarded client-IP headers. The correct hop count for a Render service behind a Netlify API proxy is not yet verified; configure it only after staging inspection. An incorrect positive count can produce inaccurate IPs and weaken rate-limit keying.
- These limits are not coordinated between backend instances and are not a distributed abuse defense.

### Validation and uniqueness

- Zod validates query and JSON input. Identifiers are normalized in backend shared validation code.
- CockroachDB unique indexes protect normalized username and email values during concurrent inserts.
- Availability endpoints are advisory; registration relies on database constraints.

### Errors, secrets, and Redis behavior

- Client errors use a common safe envelope and request ID. Database failures are mapped to safe 503/500 responses without SQL detail in API JSON.
- The centralized error handler only sends a server-side log when `req.log` is present; this app does not currently install a structured request logger, so production error observability still needs work.
- Environment variables are validated at startup. `.env` files are ignored, and `.env.example` files contain placeholders only.
- Redis is optional. Cache connection/command errors fall back to CockroachDB for availability; cache failure cannot authorize a duplicate insert.
- Health reports application, database, and Redis separately. No Redis credentials or database URL are returned by health responses.

## Current limitations and security gaps

### Logout and token revocation

`POST /api/v1/auth/logout` clears the browser's HttpOnly cookie using its original path and security attributes. The endpoint is safe to repeat and does not require a valid session. There is no token revocation store: a copied JWT remains valid until expiry even after the browser cookie is cleared. Immediate revocation would need an additional revocation mechanism and is not implemented.

### CSRF and deployment cookie policy

The API checks Origin and Fetch Metadata for state-changing requests. Requests with no Origin remain allowed for non-browser clients; clients that can set arbitrary headers are not protected by this browser-oriented check. A separate CSRF token is not implemented. The current JWT cookie uses `SameSite=Lax`; `/auth/me` is read-only, and registration, login, and logout are POSTs. Before adding authenticated state-changing operations, add an appropriate CSRF token policy. CORS does not itself stop CSRF. Production uses `Secure` cookies and should be served only over HTTPS.

The recommended deployment uses a Netlify same-origin `/api/v1` proxy to Render, avoiding a cross-site browser cookie context. Cookie forwarding through the real Netlify/Render deployment has not yet been verified. Direct browser requests from Netlify to the Render origin are not recommended with the current `SameSite=Lax` policy.

### Rate-limit scope and account abuse

IP-based counters are in memory and reset on process restart. With multiple instances, each has its own counters. Shared IPs can affect legitimate users, and distributed attackers can use multiple IPs. Availability endpoints reveal whether a username/email is registered, so they permit account enumeration. No distributed limiter, progressive delay, account-level abuse controls, email ownership verification, MFA, or abuse-monitoring pipeline is implemented.

### Operational validation

- The configured secret values and database/Redis access controls are not audited here. Rotate and provision them through a secret manager in deployment.
- No production TLS termination, WAF/gateway policy, security headers review against deployed domains, penetration test, dependency vulnerability remediation, backup restore drill, or incident-response process was verified.
- Real Redis integration and security behavior were not tested because Redis was not configured in the measured environment.
- The frontend dashboard shows account details returned by `/auth/me` and live availability results. There is no analytics or persisted check-history API. No claim is made that dashboard data is stored in localStorage.

## Recommended next controls before production

1. Decide whether short-lived JWT expiry is sufficient or immediate `jti` revocation is required.
2. Add an explicit CSRF token strategy before introducing authenticated state-changing API routes.
3. Verify the Render/Netlify proxy chain, configure `TRUST_PROXY_HOPS` precisely, and test rate-limit client IPs against spoofed forwarded headers.
4. Replace per-process limits with a distributed limiter before scaling to multiple backend instances and define enumeration/abuse policies.
5. Configure HTTPS, exact production origins, cookie attributes, secret management, and managed database/Redis access controls.
6. Run dependency/security scanning, external review, restore tests, and production-like failure/load tests.
