# Phase 05 — UI foundation

## Design direction
Modern infrastructure console: restored warm cream surfaces and burgundy accent, with the original semantic green/amber/red/blue swatches. The companion dark theme uses warm charcoal surfaces and rose accents. Both retain Inter typography and the existing spacing scale. Separate foreground variants ensure readable muted and status text without changing the original brand swatches. Light, dark, and system modes share CSS custom properties and Tailwind semantic utilities. The default is the operating-system preference; explicit preferences are persisted locally (no account or server setting).

## Implementation
- Responsive application shell: desktop sidebar, mobile native modal navigation, persistent top header, current section label, actual Render API connection state, sign-out and theme selection.
- Keyboard accessibility: skip link, native modal focus containment and Escape dismissal, focus indicators, labels and described-by errors, native button defaults, keyboard navigation for the tab-like view selectors, and reduced-motion preferences.
- Shared Button, Input, Select, Card, StatCard, Badge, StatusIndicator, Tabs, PageHeader, LoadingState, EmptyState and ErrorState components. Existing CSS class contracts remain available for Phase 04 screens.
- Login and route-error surfaces use shared controls; service listing uses shared states. Existing metrics chart colors are theme-aware.
- No backend, authentication contract, dependency, or feature scope changes.

## Verification
CI runs frontend/backend builds, all previous smoke suites, and a semantic token contrast test (4.5:1 for the selected text and background pairs in both themes, plus primary/danger action colors). This is a token-level check, not a full WCAG conformance assessment.

Manual browser checks still required:
- 360px, 768px, 1024px and wide desktop; no unexpected page overflow.
- Open/close navigation by pointer and keyboard; Escape, focus return, resizing and route changes.
- Switch all three theme settings and reload; verify OS theme changes in system mode.
- Inspect forms, focus indicators, disabled/loading buttons, charts and error states in both themes.
- Confirm previously protected routes and live data behavior with the actual Render deployment.

## Next
Phase 06 applies the foundation to all individual pages, including responsive tables/log rows, dashboard composition, detail views and metrics layouts. Phase 07 covers end-to-end/browser testing and deployment validation.
