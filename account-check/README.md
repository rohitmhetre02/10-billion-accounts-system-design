# AccountCheck frontend

React 18 and Vite client for AccountCheck. The frontend uses the Express API for availability, registration, login, and session restoration.

## Pages and behavior

- **Signup (`/`)** — validates full name, username, email, password, and confirmation. Username and email availability requests use the backend and are debounced by 500 ms. Results from an older request are ignored if the current field value has changed. Registration still relies on database uniqueness; availability does not reserve an identifier.
- **Login (`/login`)** — signs in with a username or email and password. Login success sets an HttpOnly cookie; the frontend then calls `/auth/me` to confirm the session.
- **Dashboard (`/dashboard`)** — protected route showing the authenticated user's full name, username, email, and creation date when supplied by `/auth/me`. It also offers live username and email availability checks through the existing APIs. There is no dashboard analytics or saved availability-history API.
- **System Info (`/system-info`)** — explains implemented request paths and distinguishes optional infrastructure and future scale design. It is not a live health dashboard.

## Password behavior

Submission requires at least 8 characters and no more than 72 UTF-8 bytes, matching the backend's bcrypt-compatible input limit. Uppercase, lowercase, number, and special-character indicators in the strength component are guidance; those character classes are not required by the current submit validator. Passwords exist temporarily in React component memory while the form is in use and are sent to the backend over the configured API connection. The frontend does not store passwords or JWTs in localStorage or sessionStorage.

## Authentication and sign out

Axios uses `withCredentials: true`, so the browser sends the backend's HttpOnly `ac_session` cookie. On startup, the app calls `/auth/me`; protected routes wait for this session restoration before showing the dashboard. Refreshing a valid session restores the account. An unauthenticated dashboard visit redirects to Login.

The frontend calls `POST /auth/logout` before clearing in-memory state and navigating to Login. The backend clears the current browser cookie, but does not revoke a copied JWT; it remains valid until expiry. If the logout request fails, the frontend keeps the authenticated state and reports the failure.

## Local setup

Prerequisites: Node.js and npm, plus the AccountCheck backend configured and running. From this directory:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

The default API base URL is `http://localhost:5000/api/v1`. Override it with `VITE_API_BASE_URL` in `.env` when the backend runs elsewhere. Vite normally serves the frontend at `http://localhost:5173`; configure backend `FRONTEND_URL` to that exact origin for credentialed CORS. Restart Vite after changing `.env`.

In local development, both origins use `localhost`; different ports make them cross-origin for CORS but still same-site for the `SameSite=Lax` cookie. The backend checks Origin on state-changing requests. Production uses a same-origin Netlify `/api/v1` proxy to Render so the browser keeps the current `SameSite=Lax; Secure` cookie in a same-origin context. Cookie forwarding through the real deployment remains to be verified. Broadening CORS is not a substitute for CSRF controls.

## Run frontend and backend together

1. Configure and start the backend using [`../backend/README.md`](../backend/README.md). Its local API listens at `http://localhost:5000`; set `FRONTEND_URL` to `http://localhost:5173`.
2. In another terminal, run the frontend commands above. Keep `VITE_API_BASE_URL` set to `http://localhost:5000/api/v1` unless the backend is hosted elsewhere.
3. Open `http://localhost:5173`. CockroachDB must be configured and reachable for account operations. Redis is optional.

## API integration

The frontend calls `GET /availability/username`, `GET /availability/email`, `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, and `POST /auth/logout` under the configured `/api/v1` base path. There is no `/dashboard` analytics endpoint. See [`../docs/API_CONTRACT.md`](../docs/API_CONTRACT.md) for request and response formats.

## Netlify settings

- Base directory: `account-check`
- Build command: `npm ci && npm run build`
- Publish directory: `dist`
- Build environment: `VITE_API_BASE_URL=/api/v1`, `NODE_VERSION=22.22.0`

The included [`public/_redirects`](public/_redirects) file proxies API paths before the SPA fallback. Replace the proposed Render hostname there if the assigned backend URL differs. Vite copies this file to the build output; confirm `dist/_redirects` exists before publishing.

## Manual browser checks

1. Enter a full name, unused username, unused email, and password meeting the actual limits above.
2. Wait until both availability results confirm available, then submit. A concurrent duplicate can still receive a visible `409` conflict at registration.
3. Confirm signup redirects to Login with a success message. Sign in using either username or email.
4. Confirm Login opens the protected Dashboard. Refresh and verify `/auth/me` restores the account.
5. In a private window, open `/dashboard` without a session and confirm it redirects to Login.
6. Check that no password or JWT is stored in localStorage or sessionStorage. The `ac_session` cookie should be HttpOnly and accompany `/auth/me` requests.
7. Test the dashboard availability checker with valid, taken, invalid, and backend-unavailable inputs. Availability results are advisory and do not reserve identifiers.

Browser automation is not configured, so these are manual checks, not recorded automated browser tests.

## Commands

Verified against `package.json`:

```powershell
npm run dev
npm run build
npm run preview
```
