# Phase 06 — Page redesign and session-cookie deployment fix

## Scope
Dashboard overview with four truthful summary cards and six-entry previews; services with search, type and suspension filters; service/deployment detail views with responsive metadata and contextual navigation; deployments with a displayed-status filter and per-service history; logs with accessible labels, responsive rows, live controls and visible result counts; metrics with responsive filter and chart panels; settings with appearance and security guidance; login with shared form controls.

The existing slate/indigo design system, authentication, read-only API and live log functionality remain in place. Dashboard previews and deployment status filters are deliberately bounded or applied to the displayed results rather than implying complete historical coverage.

## Login remediation
Separate frontend/backend origins can cause the cookie to be blocked. In the existing split deployment use NODE_ENV=production, COOKIE_SAME_SITE=none and the exact frontend URL in ALLOWED_ORIGINS; privacy restrictions can still prevent authentication. Recommended: deploy both builds on the same Render web service using SERVE_CLIENT=true, relative Vite API/WS URLs, and COOKIE_SAME_SITE=lax. Follow PRODUCTION.md. Keep the existing password hash and API key private. No auth bypass or browser-accessible token is introduced.

## Verification
CI builds client and server, checks authentication and protected routes, tests the static SPA fallback with a fixture and API 404s, and runs the existing mocked API, frontend, and theme-token checks. Actual Render deployment and interactive browser testing remain outstanding. No dependency additions.

## Manual acceptance
- Sign in, reload, open a deep link, and sign out on the same-origin HTTPS deployment.
- Confirm anonymous REST and WebSocket requests are denied.
- Check all nine screens in light/dark themes at mobile and desktop widths; verify navigation, filters, pagination, charts, keyboard focus and log controls.
- Verify the live upstream Render log stream and actual service data with the configured account.
