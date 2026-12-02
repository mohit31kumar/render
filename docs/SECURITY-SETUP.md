# Phase 02 — Single-admin security

**Deployment:** Same-origin hosting is recommended. See [PRODUCTION.md](../PRODUCTION.md).

## Session-cookie troubleshooting

If login returns success but the next session check returns unauthenticated, verify the request origins and the cookie rejection reason in browser DevTools. Cross-site deployments require COOKIE_SAME_SITE=none and HTTPS but may still be blocked by browser privacy settings. The recommended fix is SERVE_CLIENT=true with the single-service build commands and relative VITE_API_URL/VITE_WS_URL in [PRODUCTION.md](../PRODUCTION.md). Keep the password hash, API key, HTTP-only cookie and strict origin checks unchanged.

## Configuration

1. From `server/`, run `node scripts/hash-password.mjs`. This prompts for your private admin password and prints its scrypt hash. **Run it on a trusted machine.** (The password input is visible; do not screen-share or record the terminal.) Do not commit plaintext or hashed passwords to Git.
2. Set `ADMIN_PASSWORD_HASH` to the output in the **backend Render Web Service environment**.
3. Set `RENDER_API_KEY` as a backend-only secret.
4. Set `ALLOWED_ORIGINS` to the exact HTTPS origin(s) hosting the frontend, comma-separated, without a trailing slash, for example `https://your-frontend.onrender.com`. Avoid wildcard entries.
5. If the frontend and API are on **different sites** (different registrable domains or deployments treated as cross-site), set `COOKIE_SAME_SITE=none` in the backend environment. HTTPS is mandatory. Browser third-party-cookie restrictions may still prevent cross-site cookies; same-origin routing is the preferred production configuration.
6. For same-site UI and backend, the default `COOKIE_SAME_SITE=lax` is preferable.
7. Set the production frontend `VITE_API_URL` to the full backend API base, e.g. `https://your-backend.onrender.com/api/render`, and `VITE_WS_URL` to the full `wss://your-backend.onrender.com/api/render/logs/stream` URL; these will be normalized in Phase 04. Frontend Vite vars are baked into builds.
8. Add `ALLOWED_ORIGINS` and `COOKIE_SAME_SITE` to backend environment and deploy. The backend refuses startup without a valid admin password hash.

## Behavior and limitations

- Login: `POST /api/auth/login` body `{"password":"..."}`.
- Status: `GET /api/auth/session` returns `authenticated: boolean`.
- Logout: `POST /api/auth/logout` revokes the current session.
- All `/api/render/*` endpoints require authentication; log WebSocket connections require valid session cookies and trusted origins.
- `/health` remains public.
- Sessions expire after 8 hours, are kept in memory only (max 12 active sessions) and are revoked on backend restart or logout; this is intentional for a single-instance personal monitor. Multi-instance deployments are **not supported** without shared session storage.
- Login throttling (5 failed attempts per 15-minute window) is per-IP and in-memory. A reverse proxy's IP forwarding must be explicitly reviewed before enabling trust proxy.
- Configure cross-origin browser cookies carefully: credentials are included by the frontend, while CORS permits only allowlisted frontend origins.
- There is no database, signup flow or account recovery service. Recover access by setting a new `ADMIN_PASSWORD_HASH` in the backend environment; existing sessions are revoked on redeployment.
- Never put `RENDER_API_KEY`, password, password hash, or a cookie token in frontend source, GitHub Actions logs, issues, or commits.
- Pending security hardening before production: CI/test verification, strict Host/Origin trust validation, third-party-cookie compatibility, and dependency review.

## Smoke test checklist

- [ ] Backend starts only when `ADMIN_PASSWORD_HASH` is configured.
- [ ] Unauthenticated Render REST requests return 401 and unauthenticated WebSocket upgrades fail.
- [ ] Invalid password returns 401; repeated failures receive 429.
- [ ] Valid login sets HttpOnly cookie with correct SameSite and Secure flags.
- [ ] Session reload remains authenticated within TTL.
- [ ] Logout invalidates the session and closes its live-log socket.
- [ ] Wrong Origin POST/WS requests are refused.
- [ ] No Render API key appears in any frontend bundle or browser response.
- [ ] Existing authorized dashboard functions still operate once API URL settings are configured.
