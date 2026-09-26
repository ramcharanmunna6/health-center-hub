# M56 — Mobile/PWA, Offline & Accessibility Expansion

## 1. PWA Architecture
Health Center Hub provides a progressive web application (PWA) extension integrated directly into the Next.js frontend without creating a separate application or mobile backend:
- **Manifest**: Located at `/manifest.json` with standalone display configuration, responsive icons (192x192, 512x512), theme color `#0d9488`, and app shell start URL `/`.
- **Registration**: Client-side registration handled by `PwaRegister.tsx` on application load in production browser environments.

## 2. Installability
- **Install Prompt**: Managed via `beforeinstallprompt` event listener in `OfflineContext.tsx`.
- **Install Controls**: Responsive "Install App" button exposed in `Navbar.tsx` for desktop and mobile browsers supporting PWA installation.
- **Standalone Mode**: Clean launch without browser address bars while preserving secure session restoration via JWT validation.

## 3. Responsive Strategy
- Mobile portrait, mobile landscape, tablet, and desktop viewports optimized.
- Mobile Navigation Drawer in `Navbar.tsx` replacing desktop link bars on small screens.
- Tables wrapped in horizontally scrollable containers to prevent overflow on smartphones.

## 4. Offline Strategy
- **Network Monitoring**: Real-time detection (`ONLINE`, `OFFLINE`, `RECONNECTING`, `DEGRADED`) managed via `OfflineContext.tsx`.
- **Accessible Banners**: Visible, non-alarming aria-live status bar:
  - `"You're offline. Showing available saved information."` (Offline)
  - `"Connection restored. Checking for updates."` (Reconnecting)
- **Read-Only Mode**: Prevents misleading success reports while offline.

## 5. Cache Policy
- **App Shell & Static Assets**: Cached by Service Worker (`sw.js`).
- **UI Preferences**: Cached via `SafeOfflineCache.ts` (`hch_ui_preferences`, `hch_accessibility_settings`, `hch_language`, `hch_privacy_mode`, `hch_low_literacy`).
- **Strict Prohibition**: Healthcare records, prescriptions, FHIR payloads, clinical notes, governance evidence, and tokens are STRICTLY EXCLUDED from persistent cache.
- **Freshness Labeling**: `FRESH`, `STALE`, `EXPIRED`, `UNAVAILABLE` state indicators with explicit timestamps (`cachedAt`, `expiresAt`).

## 6. Local Storage Policy
- No passwords, JWT secrets, database credentials, raw AI prompts, or PHI persisted in `localStorage`.
- `localStorage` usage restricted to JWT access token (`hch_token`), non-sensitive UI settings, and offline action queue.

## 7. Synchronization
- Queued actions submitted upon reconnection via `syncOfflineQueue()`.
- Server-side re-authentication and re-authorization mandatory before executing any synced action.

## 8. Conflict Handling
- Preserves authoritative server state on sync conflicts.
- Conflict items tagged with status `REQUIRES_REVIEW` and flagged for explicit human review.

## 9. Authentication
- Preserves JWT validation, bcrypt hashing, RBAC, and tenant isolation.
- Mobile/PWA session restoration occurs via `/v1/auth/me`.

## 10. Privacy Mode
- Managed by `PrivacyModeManager.ts`.
- Blurs/masks sensitive PHI strings on-screen (`••• [Sensitive Data Hidden in Privacy Mode]`).
- Suppresses spoken PHI aloud in shared environments ("Sensitive information is available in Privacy Mode.").
- Listens to `document.onvisibilitychange` to mask UI when app is backgrounded on mobile devices.

## 11. Accessibility (WCAG 2.1 AA)
- Keyboard skip link (`#main-content`) in `Navbar.tsx`.
- Focus trap helper (`trapFocus`) for modal dialogs.
- ARIA live region dispatcher (`speakToScreenReader`).
- Contrast mode toggle and font size scaling (`normal`, `large`, `xlarge`) in `AccessibilityToolbar.tsx`.
- Visible focus rings (`focus:ring-2 focus:ring-teal-400`).

## 12. Voice
- Multilingual voice parsing (English, Hindi, Telugu) mapped to canonical intents.
- Zero raw audio byte persistence policy retained.
- Permission denial handled gracefully with text fallbacks.

## 13. Mobile AI
- `UniversalIntelligencePanel.tsx` optimized with touch-friendly tabs and responsive layouts.
- Non-autonomous advisory disclaimers attached to all outputs.

## 14. Emergency Information Safety
- `MobileEmergencyCard.tsx` exposes minimal emergency contacts and blood type per M3 policy.
- Contains explicit disclaimer: `"Advisory Offline Card — Full medical history requires live server authorization."`

## 15. Service Worker Policy
- `sw.js` explicitly bypasses `/api/*` requests to ensure zero authenticated health data is cached by SW.

## 16. Performance
- Minimal bundle sizes, lazy component loading, and touch target optimization (min 44x44px).

## 17. Security
- Secrets scan verified zero hardcoded credentials or connection strings in frontend assets.
- Tenant isolation and RBAC enforced across all offline and sync paths.

## 18. Testing
- Security Spec Suite: `apps/backend/src/security/m56-mobile-pwa-offline-accessibility.spec.ts` (43/43 PASS).

## 19. Limitations
- Offline mode is strictly read-only for healthcare data; mutations require live server connectivity.

## 20. External Verification Requirements
- Physical Android and iOS device testing for PWA installation and offline network transitions.
- Screen-reader validation with VoiceOver, TalkBack, and NVDA.
