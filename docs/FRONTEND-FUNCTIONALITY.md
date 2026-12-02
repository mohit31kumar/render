# Phase 04 — Frontend functionality

## Changes
- Normalize legacy origin-only and full-path HTTP/WebSocket URLs. Local Vite proxy prioritizes the WebSocket route. HTTP requests send session cookies and return readable errors.
- Authentication verifies the browser retained its session cookie, clears cached data when signed out, and preserves query parameters on login redirects. Sidebar connectivity uses an actual connection check.
- Live logs safely decode individual entries, arrays, and common envelopes; control and malformed frames are ignored. Reconnection uses up to five exponentially delayed retries, stopped for policy/session failures. Pause freezes the displayed list while a bounded 5,000-entry buffer continues collecting entries; resume catches up to the retained buffer. Reconnect button restarts the stream. The live subscription does not use historical end times.
- Historical logs use time-based pagination, reset on filter changes, and surface query errors. The selected service supplies its workspace ID when available.
- Services are retrieved via cursor pagination (100 items per page, guarded at 100 pages). Dashboard latest deployments are collected with bounded concurrency (four requests), and failures are explicitly marked as partial results. All-service deployments show the latest five per service; selecting a service enables paging through its history in batches of 20. Missing service IDs on deployment-detail links are rejected rather than guessed.
- Distinguish not-suspended services from verified runtime health. Display a truthful recent-deploy summary. Guard missing optional service metadata and invalid nested navigation links.
- Metrics validate resource, date range and resolution, sort timestamp values numerically, and show all observed chart series. Existing service-level metric endpoints are preserved.
- Add route error fallback and frontend helper smoke tests.

## Configuration
Use `VITE_API_URL=https://your-backend.onrender.com/api/render`. The legacy origin-only URL is supported; omit `VITE_WS_URL` to derive it from the backend, or specify the full `wss://your-backend.onrender.com/api/render/logs/stream` URL. Set these before the frontend build. Keep Phase 02 backend session and CORS settings.

## Verification
From `client/`:
```sh
npm ci
npm run build
npx tsc src/monitor-utils.ts --target ES2022 --module ESNext --moduleResolution bundler --skipLibCheck --outDir .test-build
node scripts/frontend-smoke.mjs
```

CI includes prior backend and auth regression suites.

## Limitations
- Actual Render credentials, live stream payload compatibility, session cookies in the deployment browser, and end-to-end navigation still need live validation.
- The app remains service-oriented; project-wide logs and a separate workspace picker are not implemented. Services carry their owner ID for log requests. Deployment-detail logs are time-filtered service logs, not guaranteed deployment-specific logs.
- The full responsive theme, component redesign, accessibility refinements, and page layouts are reserved for Phases 05 and 06.
- Deployment summaries deliberately show recent data rather than unbounded history.
