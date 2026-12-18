# Project architecture

- Calendar date windows and multi-day placement use pure local-date helpers in `src/lib/calendarDisplay.ts`; this keeps week-start preferences and cross-week rendering testable without changing event data.
- Calendar date selectors and the inline daily timeline are presentation components; both four-week and month views reuse the calendar page's existing event and friend queries.
- Account deletion runs through a JWT-validated server function (`src/lib/deleteAccount.functions.ts`), removes files through Storage APIs, purges public data via a service-role-only RPC, then deletes the auth account; this prevents users selecting another account and avoids storage orphans.
- Reports and blocks use shared safety controls and restrictive read policies across UGC tables; moderation decisions require the protected platform-admin role rather than event/group admin privileges.
- Public share links use the canonical app URL, web auth keeps its own origin, and native external links/shares use guarded Capacitor plugins; this keeps web behavior intact while avoiding native-only URL schemes.
- Native push uses the Firebase Messaging plugin (FCM tokens, never APNs tokens), owner-scoped registration and a private activity outbox; recipient data and destinations are resolved server-side to prevent forged deliveries.
- Notification taps use shared allowlisted route helpers and recipient matching; keep listeners mounted through sign-in so cold-start taps can open safely after authentication.
- Due notifications use one hourly, idempotent database job in each recipient's stored timezone; day-of reminders and date-poll deadline alerts reuse activity inserts rather than bypassing notification preferences.
- Home feed windows use pure local-date selectors, and memory photos reuse existing event-photo access; this keeps date/attendance rules testable without duplicating event data or changing permissions.
- The web app runs on TanStack Start: pages are file routes in `src/routes/` (sign-in state comes from the root route via `useAuthed`), legacy React Router call sites go through `src/lib/router-compat.tsx`, and browser-called server logic lives in `src/lib/*.functions.ts` server functions; database-triggered functions stay as edge functions because Postgres calls their fixed URLs.
- The native phone app lives in `expo/` (Expo Router + NativeWind) and reaches data only through typed operations under `src/routes/api/public/`, never direct table calls; installed builds keep calling the routes they shipped with, so those stay backward compatible.
