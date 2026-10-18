# App review & improvement pass — 2026-07-17

A full review of the frontend (UI/UX, component architecture, SEO, feature completeness)
and backend (data model, permissions, endpoint security, reliability), followed by an
implementation pass on the highest-value fixes. Everything marked **[done]** below was
implemented and verified in this pass; the rest is a prioritized backlog.

Verified: `manage.py test` — 53 tests green · `manage.py makemigrations --check` clean ·
`npm run build` + `npm run lint` clean · throttle and password-reset flows exercised
against the running dev stack.

---

## 1. Where the app stands

The codebase is in good shape for a prototype-to-v1 app. The spec in AGENTS.md is
faithfully implemented through build-order step 8: auth (allauth headless), teams +
join codes, profiles/roster, events + RSVP, results/record, tactics board, ratings,
announcements/comments, plus web push with Celery-driven reminders — which is further
than the spec's own baseline. Team scoping is enforced server-side with the 404-not-403
convention throughout, roles gate every write, and the frontend is a clean
React 19 + TanStack Query 5 app with a coherent design system (brand-book.html) that
components follow consistently.

**On "JWT security":** the app deliberately does not use JWTs. Auth is allauth headless
in browser mode — session cookies (`SameSite=Lax`) + CSRF token, which the SPA
bootstraps via `/api/auth/browser/v1/config`. For a same-origin SPA this is the safer
default (no token storage in JS, server-side revocation for free). JWTs only become
relevant when the mobile app lands — that's allauth headless "app" mode or
dj-rest-auth + simplejwt, per the spec's note.

## 2. Findings → what was done

### Backend — security

| Finding | Severity | Status |
| --- | --- | --- |
| No rate limiting anywhere; join-code endpoints brute-forceable | High | **[done]** DRF `AnonRateThrottle` (120/min) + scoped throttles: resolve 30/min, join 10/min (`teams/views.py`, settings). Verified live: 31st anon resolve → 429. Tested. |
| No production security headers/cookies | High | **[done]** `not DEBUG` block in settings: `SECURE_PROXY_SSL_HEADER` (nginx sets X-Forwarded-Proto), secure session/CSRF cookies, HSTS (1 day default, env-raisable), nosniff, referrer-policy. |
| `Rating.value` accepted any float (negative, 1e308) | Medium | **[done]** Validated against the attribute's `scale_max`, or 10 for attribute-less match marks; `scale_max` itself bounded 1–100. Tested. |
| `jersey_number` accepted up to 32767 | Low | **[done]** Bounded 0–99 in the serializer. Tested. |
| `SECRET_KEY` insecure default would boot in prod | Medium | Backlog: fail hard at startup when `not DEBUG` and the default key is present. |
| `join_code` returned to *all* team members via `GET /teams/{id}` (spec says invites are coach/admin-managed; UI already hides it from players) | Low | Backlog: null the field in the serializer for non-coach/admin requesters. |
| Email verification `optional` with no real email backend in prod | Low | Backlog: wire SMTP (or SES/Mailgun) env vars, then tighten to `mandatory`. Frontend flow is now ready (see below). |

### Backend — data model & reliability

| Finding | Severity | Status |
| --- | --- | --- |
| `Rating` had **no unique constraint** on (membership, attribute, event) although both rating views `update_or_create` on exactly that triple — concurrent submits could store two "truths" | High | **[done]** `UniqueConstraint(..., nulls_distinct=False)` (the NULL/NULL "overall" rows are the common case) + dedup-then-constrain migration `ratings/0002`. Tested at the DB level. |
| `LineupSlot` allowed the same player in two slots — only view-level checks | Medium | **[done]** Partial `UniqueConstraint(lineup, membership) WHERE membership IS NOT NULL` + dedup migration `tactics/0002`. Tested. |
| Web-push delivery ran **inline in request handlers** (create event / announcement / lineup pick = one blocking HTTP call per subscribed device) | Medium | **[done]** `notify_users` now enqueues `notifications.tasks.send_push_task` on the existing Celery worker, falling back to inline send if the broker is down. Reminder semantics unchanged. *(Since 2026-10-18: replaced by kvn-notify in worker mode; Celery and Redis are gone. See AGENTS.md §8.)* |
| Almost no tests (only 2, timezone-related) — the permission layer, the app's core promise, was unverified | High | **[done]** 51 new API tests: team scoping (404-not-403), role gates on every write, membership edit/captain/role rules, leave-team edge cases, join-code flow + throttle, rating visibility + validation + upsert, lineup attending-only/duplicate rules, event RSVP/result/cancel/recurrence/record. |
| List endpoints unpaginated | Low | Backlog: fine at team scale; add pagination to events/comments before multi-season history grows. Frontend consumes bare arrays, so do both sides together. |
| Event PATCH allows editing cancelled/past events; no reschedule notification | Low | Backlog: guard + "time changed" notification on start_time change. |

### Frontend — missing functionality (the "prototype-complete" gaps)

| Finding | Status |
| --- | --- |
| **Password reset didn't exist** — and `HEADLESS_FRONTEND_URLS` already points reset emails at `/account/password/reset/{key}`, which 404'd. Login had no "forgot password" | **[done]** `/forgot-password` (request page, linked from Login) + `/account/password/reset/:key` (set new password). API helpers treat allauth's post-reset 401 as the success it is. Flow verified against the live backend. |
| **Email verification link 404'd** (`/account/verify-email/{key}` in backend config, no route) | **[done]** Route + page. Click-to-confirm rather than verify-on-mount, so mail-scanner prefetches can't burn the key. |
| **No 404 page** — any bad URL rendered a blank screen | **[done]** Catch-all `NotFound` route. |
| **Coaches couldn't edit events** — `updateEvent`/`EventUpdate` existed in the API layer, unused; a typo'd kickoff time meant cancel-and-recreate | **[done]** "Edit details" drawer on EventDetail (opponent/home-away or title, start, meet, location, notes), prefilled, ISO↔local-wall-clock conversion handled. |
| **Event notes were write-never, show-never** — model + API field existed, no UI | **[done]** Notes textarea in the create and edit drawers; notes rendered on EventDetail. |
| Recurring-series editing ("this and following"), event deletion, avatar/crest upload, player-facing match-ratings history, in-app notification center | Backlog — roughly in that order of user value. |

### Frontend — components & UX

- **Component architecture is sound**: pages own data via TanStack Query, small shared
  components (`Drawer`, `Select`, `DateInput`, `EventTimeline`, `RosterRow`), a portal
  pattern for header actions, role-aware rendering per the spec. Two things to watch,
  both backlog:
  - `RosterRow` seeds `useState` from props (stale after a background refetch);
    `Settings` already uses the better local-override pattern — align on that.
  - No error boundary / global query-error surface; each page hand-rolls inline errors.
- **Accessibility** — the biggest UX debt found: segmented controls and position pills
  were `<span onClick>` — invisible to keyboards and screen readers.
  **[done]** All segs (schedule filter, event type, home/away ×2, settings tabs,
  preferred foot) and position pills are now real `<button type="button">` with
  `aria-pressed`, `role="group"` labels, and `:focus-visible` rings; textareas gained
  the standard input styling. The tactics board's drag-and-drop still has no keyboard
  path — that's a known dnd-kit project (backlog).

### SEO

An auth-walled SPA has exactly three crawlable surfaces: the login/landing URL, join
links people share in chats, and password-reset links. Accordingly:

- **[done]** `meta description` + OpenGraph/Twitter tags in `index.html` — link
  previews in WhatsApp/iMessage (where join links actually travel) now show a name,
  description and icon instead of a bare URL.
- **[done]** `robots.txt` — `/teams`, `/join/`, `/account/`, `/api/` disallowed;
  invite and reset URLs must never be indexed.
- **[done]** Per-route `document.title` via a `usePageTitle` hook ("Schedule · Matchday
  FC · Matchday") — titles were previously "Matchday" on every screen; this is also a
  history/tab-management usability fix.
- Backlog: a real public landing page at `/` (the only way to rank for anything);
  self-host the Google Fonts (removes a third-party render-blocking request and makes
  the PWA truly offline-capable); `sitemap.xml` once there are public pages.

## 3. Recommended next steps, in order

1. **Wire a real email backend** (SMTP env vars) — password reset and verification are
   now fully built on both ends and only lack delivery; then set
   `ACCOUNT_EMAIL_VERIFICATION = "mandatory"`.
2. **Fail-hard startup check** for default `SECRET_KEY` in prod, and hide `join_code`
   from player-role responses.
3. **Reschedule notifications + edit guards** (no editing cancelled/started events).
4. **RosterRow state pattern + an app-level error boundary.**
5. **Public landing page**, then font self-hosting and sitemap.
6. **Pagination** for events/comments (API + frontend together).
7. Mobile groundwork when it starts: allauth headless app-mode tokens (this is the
   point where token/JWT auth actually enters the picture).
