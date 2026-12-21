# AccountCheck API Contract

Version `v1` — local base URL: `http://localhost:5000/api/v1`  
Content type for JSON requests: `application/json`

This contract documents implemented endpoints only. The frontend dashboard uses `/auth/me` and availability routes; there is no dashboard analytics endpoint. Successful account responses never contain `passwordHash` or a JWT string. Login returns the JWT only through an HttpOnly cookie, not in JSON.

## Common error envelope

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [
      { "field": "username", "code": "INVALID_FORMAT", "message": "Use 3–30 letters, numbers, or underscores." }
    ]
  },
  "requestId": "c4a834fe-013a-4f76-bf07-6dd6b92b58ee"
}
```

`details` may be omitted when the error is not field-specific. Error messages are safe for clients. SQL errors, stack traces, credentials, password hashes, and JWTs are not returned. The API adds an `X-Request-Id` response header.

## Validation and normalization

- Username: trim surrounding whitespace, lowercase, then require 3–30 ASCII letters, digits, or underscores. Internal whitespace and special characters are rejected.
- Email: trim surrounding whitespace, lowercase, validate standard email syntax, and cap at 254 characters. Plus-addressing and dots are preserved.
- Full name: trim and require 2–100 characters.
- Password: require at least 8 characters and at most 72 UTF-8 bytes. Passwords are never trimmed or normalized.
- Registration rejects unknown body properties.

The Express application has a global in-process limit of 100 requests per IP per 15 minutes. Login has a separate in-process limit of 10 requests per IP per 15 minutes. These counters are not shared across multiple backend instances.

For state-changing methods (`POST`, `PUT`, `PATCH`, `DELETE`), a supplied browser `Origin` must exactly match the configured `FRONTEND_URL`. Requests marked `Sec-Fetch-Site: cross-site` are rejected. Requests with no `Origin` are allowed for non-browser API clients such as Postman; this policy is not authentication and does not replace a future CSRF token strategy for new authenticated state-changing routes. CORS alone is not treated as CSRF protection.

## `GET /health`

**Full URL:** `/api/v1/health`  
**Authentication:** none  
**Query/body:** none

`200 OK` when CockroachDB is reachable; Redis may be `up`, `down`, or `not_configured`:

```json
{
  "success": true,
  "message": "AccountCheck API is running",
  "status": { "application": "up", "database": "up", "redis": "not_configured" }
}
```

`503 Service Unavailable` when the database query fails; the body reports application `up` and database `down`. A Redis-only failure does not fail health because availability checks use the database fallback.

## `GET /availability/username`

**Full URL:** `/api/v1/availability/username?username=rohit_dev`  
**Authentication:** none  
**Query:** required single string `username`

`200 OK`:

```json
{ "success": true, "data": { "username": "rohit_dev", "available": true } }
```

An existing identifier returns the same format with `available: false`. The API checks the optional Redis cache, then uses CockroachDB's unique normalized-username index on a miss or cache failure. A positive result is advisory and does not reserve the value.

Statuses: `200` found/available result; `400` missing or invalid query; `429` rate limited; `503` database unavailable; `500` unexpected server error.

## `GET /availability/email`

**Full URL:** `/api/v1/availability/email?email=rohit%40example.com`  
**Authentication:** none  
**Query:** required single string `email`

`200 OK`:

```json
{ "success": true, "data": { "email": "rohit@example.com", "available": true } }
```

The canonical lowercase email is returned; plus-addressing and dots remain unchanged. The API checks optional Redis, then the CockroachDB unique normalized-email index on cache miss/failure. Availability is advisory and does not verify mailbox ownership.

Statuses: `200` found/available result; `400` missing or invalid query; `429` rate limited; `503` database unavailable; `500` unexpected server error.

## `POST /auth/register`

**Full URL:** `/api/v1/auth/register`  
**Authentication:** none  
**Body:**

```json
{
  "fullName": "Rohit Kumar",
  "username": "Rohit_Dev",
  "email": "Rohit@example.com",
  "password": "Example-pass-482!"
}
```

`201 Created`:

```json
{
  "success": true,
  "message": "Account registered successfully",
  "data": {
    "user": {
      "id": "a2deaa71-ec32-4498-9077-9d2e0b99ed0d",
      "fullName": "Rohit Kumar",
      "username": "rohit_dev",
      "email": "rohit@example.com",
      "createdAt": "2026-12-22T10:00:00.000Z"
    }
  }
}
```

The API bcrypt-hashes the password, then inserts the account. It does not issue a login cookie. Database unique indexes decide concurrent username/email conflicts. A duplicate returns `409 Conflict`, for example `USERNAME_TAKEN` or `EMAIL_TAKEN`:

```json
{
  "success": false,
  "error": {
    "code": "USERNAME_TAKEN",
    "message": "Username is already taken.",
    "details": [{ "field": "username", "code": "DUPLICATE", "message": "Choose another username." }]
  },
  "requestId": "c4a834fe-013a-4f76-bf07-6dd6b92b58ee"
}
```

Statuses: `201` created; `400` validation/body error; `409` duplicate normalized username/email; `429` global request limit; `503` database/retry exhaustion; `500` unexpected server error.

## `POST /auth/login`

**Full URL:** `/api/v1/auth/login`  
**Authentication:** none  
**Body:**

```json
{ "identifier": "rohit_dev", "password": "Example-pass-482!" }
```

`identifier` can be a username or email. Successful `200 OK` returns public account fields and sets `ac_session` as an HttpOnly cookie:

```json
{
  "success": true,
  "message": "Signed in successfully",
  "user": {
    "id": "a2deaa71-ec32-4498-9077-9d2e0b99ed0d",
    "fullName": "Rohit Kumar",
    "username": "rohit_dev",
    "email": "rohit@example.com",
    "createdAt": "2026-12-22T10:00:00.000Z"
  }
}
```

The cookie uses `HttpOnly`, `SameSite=Lax`, path `/api/v1`, and `Secure` in production. Its expiry follows `JWT_EXPIRES_IN` (default `15m`). The HS256 JWT is signed with `JWT_SECRET` and checked against issuer `accountcheck-api` and audience `accountcheck-web`. Axios sends cookies with `withCredentials: true`; browser JavaScript does not receive the token value.

Statuses: `200` success; `400` malformed/invalid body; `401` generic `INVALID_CREDENTIALS`; `429` login or global limit; `503` database unavailable; `500` unexpected server error.

## `GET /auth/me`

**Full URL:** `/api/v1/auth/me`  
**Authentication:** valid `ac_session` cookie required  
**Query/body:** none

`200 OK` verifies the signed cookie and reads the account's public fields from CockroachDB:

```json
{
  "success": true,
  "user": {
    "id": "a2deaa71-ec32-4498-9077-9d2e0b99ed0d",
    "fullName": "Rohit Kumar",
    "username": "rohit_dev",
    "email": "rohit@example.com",
    "createdAt": "2026-12-22T10:00:00.000Z"
  }
}
```

Statuses: `200` authenticated; `401` cookie absent/invalid/expired or account absent; `429` global limit; `503` database unavailable; `500` unexpected server error.

## `POST /auth/logout`

**Full URL:** `/api/v1/auth/logout`  
**Authentication:** no valid cookie required; clearing an absent or expired cookie is safe  
**Body:** none

`200 OK` clears the `ac_session` cookie using the original `/api/v1` path, `HttpOnly`, `SameSite=Lax`, and production `Secure` attributes. No `Domain` attribute is set.

```json
{
  "success": true,
  "message": "Signed out successfully"
}
```

The operation is safe to repeat. It clears this browser's cookie; it does not revoke a previously copied JWT, which remains valid until expiry. Immediate token revocation is not implemented.

Statuses: `200` cookie-clearing response; `403` supplied browser Origin is not allowed or request is marked cross-site; `429` global rate limit; `500` unexpected server error.

## Not implemented

There is no `GET /dashboard`, token revocation store, analytics endpoint, or persisted check-activity endpoint. The React dashboard uses the public user returned by `GET /auth/me` for account details and the existing availability endpoints for live checks. It does not display account totals or saved activity history.
