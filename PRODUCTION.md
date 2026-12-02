# Render Monitor — Production deployment

## Recommended: one Render Web Service (same origin)

This avoids third-party cookie blocking and preserves HTTP-only authentication, including WebSockets. The frontend and backend are built from this repository and served at one HTTPS hostname.

| Render setting | Value |
| --- | --- |
| Root Directory | Leave blank (repository root) |
| Build Command | `cd client && npm ci --include=dev && npm run build && cd ../server && npm ci --include=dev && npm run build` |
| Start Command | `node server/dist/index.js` |
| Health Check Path | `/health` |

Environment (set before building):

| Variable | Value |
| --- | --- |
| NODE_ENV | production |
| SERVE_CLIENT | true |
| RENDER_API_KEY | Existing server-only API key |
| ADMIN_PASSWORD_HASH | Existing server-only scrypt hash |
| ALLOWED_ORIGINS | Exact HTTPS URL of this web service |
| COOKIE_SAME_SITE | lax |
| VITE_API_URL | /api/render |
| VITE_WS_URL | /api/render/logs/stream |

Do not set PORT manually. For an existing backend service, change its root directory/build/start commands and environment, redeploy, and open its HTTPS URL directly. Keep the existing separate frontend until the new deployment is verified; you may then retire it yourself. Do not expose secrets in VITE_* variables.

## Existing two Web Services: same-origin proxy (migration option)

When retaining the existing frontend Web Service that starts with `npm run preview`, configure its runtime proxy to the backend. The browser uses only the frontend origin. This avoids third-party cookies without changing either service's root directory or build/start commands. Vite preview is a transitional compatibility option, not the recommended long-term production server.

Backend environment: `SERVE_CLIENT=false`, `NODE_ENV=production`, `COOKIE_SAME_SITE=lax`, `ALLOWED_ORIGINS` equal to the exact frontend HTTPS URL. Preserve the existing `ADMIN_PASSWORD_HASH` and `RENDER_API_KEY`.

Frontend environment:
- `BACKEND_PROXY_TARGET`: backend HTTPS origin (no API path).
- `VITE_API_URL=/api/render`
- `VITE_WS_URL=/api/render/logs/stream`
- `VITE_APP_ENV=production`

Rebuild and deploy the frontend. Open the frontend URL; its HTTP and WebSocket API requests are forwarded to the backend, preserving the browser Origin and host-only HttpOnly cookies. The backend continues to authenticate every protected endpoint and WebSocket upgrade. This configuration is not applicable to a Render Static Site.

## Alternative: separate frontend and backend

Backend root directory: server; build `npm ci --include=dev && npm run build`; start `npm start`. Set SERVE_CLIENT=false, NODE_ENV=production, RENDER_API_KEY, ADMIN_PASSWORD_HASH and ALLOWED_ORIGINS to the exact frontend HTTPS origin. For cross-site requests set COOKIE_SAME_SITE=none (Secure is automatic in production). Browser third-party cookie restrictions may still block the session; use the same-origin deployment instead.

Frontend static site root directory: client; build `npm ci --include=dev && npm run build`; publish directory dist. Configure SPA rewrite /* to /index.html. Set VITE_API_URL to the full backend HTTPS URL plus /api/render and VITE_WS_URL to the backend WSS URL plus /api/render/logs/stream. Rebuild after editing VITE_* variables.

## Verification
- GET /health returns {"status":"ok"}.
- Anonymous GET /api/render/services returns 401, and unknown API URLs return 404.
- Open the deployed UI, sign in, reload, check API status and test a live log subscription. Sign out and verify protected endpoints reject the expired session.
- In DevTools, inspect Network login and session requests. Check cookie rejection reasons; never copy or share the cookie value, password, password hash or API key.
- Keep sessions on one backend instance; a restart invalidates in-memory sessions.
- See [security setup](docs/SECURITY-SETUP.md) and [backend reliability](docs/BACKEND-RELIABILITY.md).

The keep-alive workflow can ping the existing RENDER_URL secret plus /health. FRONTEND_URL is optional for a separate frontend web service; remove it if you retire that service.
