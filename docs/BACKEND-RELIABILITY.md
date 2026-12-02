# Phase 03 — Backend and Render API reliability

## Implemented

- Express 4 async errors go through a centralized error handler. Errors have stable `code` and `message` fields; raw Render errors and secrets are not returned.
- Service/deployment IDs, pagination, log filters and metric inputs are validated. Requests remain read-only, with fixed upstream endpoint paths and no redirects.
- Upstream HTTP requests and WebSocket handshakes have a configurable timeout; upstream credential failures are distinct from expired app sessions. HTTP 429 preserves a numeric Retry-After header when supplied.
- Historical logs, label values and WebSocket subscriptions share validated filters and workspace resolution. Multi-value parameters are transmitted as repeated query keys.
- Workspace membership is cached for five minutes. An explicit workspace takes precedence over the optional configured default; if neither is provided, a sole accessible workspace is selected, or a common service owner is inferred. Mixed-workspace resources require explicit resolution; Render also enforces regional and resource constraints.
- Production startup requires a Render API key and valid timeout settings. Phase 02 authentication and origin checks are retained.
- Backend HTTP regression tests use Undici MockAgent, without real Render credentials or requests. The authentication smoke test covers unauthorized and invalid-filter WebSocket connections.

## Configuration

| Backend variable | Default | Purpose |
| --- | --- | --- |
| RENDER_API_KEY | Required in production | Existing server-only Render credential |
| RENDER_TIMEOUT_MS | 15000 | HTTP request and WebSocket handshake timeout; integer 1000–120000 |
| RENDER_OWNER_ID | Unset | Optional default accessible workspace ID |

Keep all Phase 02 authentication configuration. No new database or dependency is introduced.

## Verification

Run from `server/`:

```bash
npm ci
npm run typecheck
npm run build
node scripts/auth-smoke.mjs
node scripts/api-smoke.mjs
```

CI also builds the frontend. These tests use simulated HTTP upstream responses; they do not demonstrate connectivity to a real Render workspace, successful authenticated upstream WebSocket delivery, or production deployment. Check those with your own protected deployment after configuration.

## Reference contracts

- https://api-docs.render.com/reference/list-owners
- https://api-docs.render.com/reference/list-services
- https://api-docs.render.com/reference/list-deploys
- https://api-docs.render.com/reference/list-logs
- https://api-docs.render.com/reference/list-logs-values
- https://api-docs.render.com/reference/subscribe-logs
- https://api-docs.render.com/reference/get-cpu
- https://api-docs.render.com/reference/get-http-latency

## Remaining work

- Phase 04: frontend URL normalization, live-stream message decoding, reconnection and pause, error/empty states, pagination, chart data handling, and workspace selection UI.
- This phase supports the existing service-oriented UI. Project-wide logs and non-service workspace inference are not added.
- Review dependency audit findings separately; do not automatically apply breaking package upgrades.
