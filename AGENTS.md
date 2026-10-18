# Football team manager — build spec

A team management web app for European football (5-a-side up to 11-a-side amateur/club teams), inspired by apps like Heja. A coach or admin runs a team; players join via an invite link and manage their own profile. The same backend powers a web app now and a mobile app later.

This document is the source of truth for the data model and the decisions made during design. Pair it with `brand-book.html` for the frontend visual system.

---

## 1. Architecture

- **Backend:** Django + Django REST Framework. API-first, no server-rendered templates for app screens. All app data is read and written over JSON endpoints so the same API serves the web frontend and a future mobile app.
- **Frontend:** React + TypeScript (Vite), TanStack Query for server state. Chosen so a future React Native / Expo app can share types and the API client. The tactics board relies on a drag-and-drop library (dnd-kit).
- **Database:** PostgreSQL.
- **Deployment:** Each service (backend, frontend, database) runs in its own Docker container on the VPS, fronted by the host Nginx. Serve the frontend at `/` and the API under `/api` on the same domain to avoid CORS entirely.
- **IDs:** UUID primary keys everywhere (cleaner for a public API and avoids leaking row counts).

---

## 2. Authentication

Use **django-allauth** as the authentication system, configured so social sign-in can be enabled later without rework.

- Run allauth in **headless mode** (its first-party JSON API) so the SPA and the mobile app both authenticate against the same endpoints. If JWT semantics are preferred for mobile, `dj-rest-auth` + `djangorestframework-simplejwt` on top of allauth is the established alternative — pick one and stay consistent.
- Start with **email + password**. Wire the social provider plumbing (Google, Apple at minimum) but keep providers behind config/feature flags until needed; enabling a provider should be a settings + credentials change, not a code change.
- Custom user model from day one (`AbstractUser` or `AbstractBaseUser`) keyed by email. This is hard to change later, so do it in the first migration.
- Confirm the current allauth headless endpoint shapes against the live django-allauth docs when implementing — the API surface has evolved.

### Invite-accept is part of auth
A stranger opening an invite link must become a user before joining. The flow:

1. Open link `/(j|join)/<token>` → frontend resolves the team name and invite validity from a public-ish endpoint (token only, no member data).
2. User signs up or logs in (allauth).
3. Backend validates the token (active, not expired, not revoked) and creates a `Membership` for that user on that team with the **role carried by the invite** (the joiner never picks their own role).
4. User fills in profile fields (number, positions, foot) which write to `User` / `Membership`.

---

## 3. Data model

Entities, key fields, and relationships. `*` = nullable.

### User
- `id`, `email` (unique, login), `name`, `preferred_foot` (left / right / both)
- Intrinsic to the person, shared across all their teams.

### Team
- `id`, `name`, `crest*`, `created_by` → User, `created_at`
- A user can belong to **many** teams; the UI scopes everything to a "current team" (team switcher on Home).

### Membership  *(join of User ↔ Team — the spine of the app)*
- `id`, `user` → User, `team` → Team, `role` (player / coach / admin — extensible to head coach, assistant), `jersey_number*`, `is_captain` (one captain per team — enforce with a partial unique constraint), `availability` (available / injured / unavailable) + `availability_note*` + `available_from*`, `joined_at`
- Team-scoped data lives here, not on User: number, positions, captaincy, availability.

### Position  *(controlled lookup)*
- `id`, `code` (e.g. `GK`, `CB`, `LB`, `RB`, `DM`, `CM`, `CAM`, `LW`, `RW`, `ST`), `name`, `group` (goalkeeper / defender / midfielder / forward), `sort_order`
- Seeded list, not free text. The `group` drives squad grouping; `sort_order` drives display.

### MembershipPosition  *(ordered join of Membership ↔ Position)*
- `id`, `membership` → Membership, `position` → Position, `order`
- A player has many positions. **`order = 0` is the primary** (used for squad grouping and the out-of-position check on the tactics board).

### Invite
- `id`, `team` → Team, `token` (random, in the URL), `role` (granted on join), `expires_at*`, `max_uses*`, `use_count`, `is_active`, `created_by` → Membership, `created_at`
- Reusable link, not single-use. Supports a use count and revoke (`is_active = false`).

### Event
- `id`, `team` → Team, `type` (match / training), `title*`, `start_time`, `end_time*`, `meet_time*` (distinct from kickoff/start), `location*`, `notes*`, `created_by` → Membership
- Match-only fields, null for trainings: `opponent*`, `home_away*`, `our_score*`, `opponent_score*` (scores null until the result is set).
- Recurrence: support recurring trainings. Simplest viable approach: a `recurrence_rule*` plus a generator that materializes individual `Event` rows, so each occurrence has its own RSVPs and lineup. (Avoid trying to RSVP against an abstract series.)

### Attendance  *(RSVP)*
- `id`, `event` → Event, `membership` → Membership, `status` (attending / maybe / declined), `reason*` (e.g. "injured, back in 2 weeks" on a decline), `responded_at`
- Unique on (`event`, `membership`). Absence of a row = "no response", tracked so the coach can nudge.

### Lineup
- `id`, `event` → Event (one lineup per event for now), `format` (5, 6, 7, 9, 11), `formation*` (label like `2-3-1`, used only to **seed** slot positions)
- Players selectable for a lineup come from those who RSVP'd **attending** to that event.

### LineupSlot
- `id`, `lineup` → Lineup, `membership*` → Membership (null = empty slot), `position*` → Position (the slot's role), `x`, `y` (free coordinates on the pitch, 0–1 normalized), `role` (starter / bench)
- Coordinates are stored directly so a coach can nudge players anywhere; formation just seeds them. `role` separates the matchday squad / starters / bench.

### RatingAttribute  *(coach-defined)*
- `id`, `team` → Team, `name`, `scale_max` (e.g. 10), `sort_order`, `is_active`
- One shared set per team to start (not position-specific). Coaches add/reorder/retire attributes.

### Rating
- `id`, `membership` → Membership (subject), `attribute*` → RatingAttribute, `event*` → Event, `value`, `rated_by` → Membership, `created_at`
- `event` null = standing/overall rating; `event` set = post-match rating.
- `attribute` **nullable** on purpose: a row with an attribute is an attribute score; a row without one (attribute null) is a single aggregate / match mark (the "7.5" in recent match ratings). This lets one table serve attribute profiles and single match scores.

### Announcement
- `id`, `team` → Team, `author` → Membership, `body`, `is_pinned`, `created_at`
- Coach posts; pinned ones surface on Home.

### Comment  *(optional, on events)*
- `id`, `event` → Event, `author` → Membership, `body`, `created_at`
- For coordination threads on a match/training (kit, carpools, etc.).

---

## 4. Multi-tenancy, permissions, visibility

This is the "nobody outside the team sees anything" requirement, enforced server-side — never just hidden in the UI.

- **Team scoping:** every queryset is filtered to teams the requesting user has a `Membership` in. A user acting on a team they don't belong to gets a 404, not a 403 (don't confirm existence).
- **Role checks:** creating events, editing lineups, managing attributes, posting announcements, and creating/revoking invites require coach/admin role on that team. Use DRF permission classes + per-object checks.
- **Ratings visibility (decide and lock early):** coach/admin write only. For reads, start with coach/admin-only, with the option for a player to read **their own** ratings. Don't expose other players' ratings to non-coaches.
- **Invite token endpoint:** resolving a token returns team name + validity only — never member data — so an unauthenticated invitee sees just enough to decide to join.

---

## 5. Frontend information architecture

Bottom nav: **Home · Schedule · Squad · Tactics · Ratings**. Settings lives inside Home (header gear). Screens render differently by role (e.g. "new event" / "invite players" only for coaches) rather than being separate screens.

Mocked screens, for reference: event detail + RSVP, squad roster (grouped by primary position), tactics board, player ratings, Home dashboard, coach invite screen, and the join/profile screen.

---

## 6. API surface (sketch)

Resource-oriented, all under `/api`, all team-scoped where relevant.

- `auth/*` — allauth headless (signup, login, logout, social, session/token)
- `teams/`, `teams/{id}/` — create, list mine, retrieve, update
- `teams/{id}/members/`, `members/{id}/` — roster, profile (number, positions, foot, captain, availability)
- `invites/`, `invites/{token}/` (resolve), `invites/{token}/accept/`, `invites/{id}/revoke/`
- `teams/{id}/events/`, `events/{id}/` — filter by type / upcoming / past
- `events/{id}/attendance/`, `events/{id}/attendance/me/` (set my RSVP)
- `events/{id}/result/` — set match score
- `events/{id}/lineup/`, lineup slots nested or as `lineups/{id}/slots/`
- `teams/{id}/rating-attributes/`
- `members/{id}/ratings/?event=` — overall vs per-match
- `teams/{id}/announcements/`
- `events/{id}/comments/`

---

## 7. Build order (vertical slices, each shippable)

1. **Auth** — custom user, allauth (headless), email+password, social plumbing behind config.
2. **Teams + invites + memberships** — team creation, reusable invite link with role/expiry/revoke, the invite-accept chain, and the **team-scoping permission layer** (build it here, don't retrofit).
3. **Member profiles + roster** — positions lookup seeded, multi-position with primary, number, foot, captain, availability; squad grouped by primary position.
4. **Events + RSVP** — match/training, meet time, recurring trainings, attendance with reasons + no-response tracking.
5. **Match results** — set score, derive season record / form.
6. **Tactics board** — format + formation seed, drag-and-drop with stored coordinates, attending-only pool, out-of-position highlighting, starter/bench.
7. **Ratings** — coach-defined attributes (shared set), overall + per-match (nullable attribute for single marks), visibility rules, bulk "rate the squad" after a result.
8. **Home + extras** — dashboard (next event, form, pinned announcement), announcements, event comments, notifications, team switcher.

---

## 8. Decisions log (so nothing is lost)

- Positions: controlled list, multi-select, `order = 0` is primary and drives grouping.
- Captain: per-team boolean on membership, one per team.
- Events: single model for match + training; match fields nullable; recurrence materializes individual occurrences.
- Meet time is separate from start/kickoff time.
- Declines can carry a reason; no-response is tracked (absence of an attendance row).
- Tactics: formation only seeds; real x/y stored per slot; starter/bench/matchday distinguished via slot `role`; selectable pool = attending RSVPs; flag players placed out of their listed positions.
- Ratings: overall vs per-match distinguished by `event`; `attribute` nullable so the same table holds attribute scores and single match marks; one attribute set per team to start; coach-write, restricted reads.
- Announcements (pinned) and event comments are first-class.
- Multi-team per user; UI scopes to a current team with a switcher; screens are role-aware.
- Invites are reusable objects with role, expiry, use count, and revoke; role is fixed by the invite.
- Auth via allauth (headless), social-ready, custom user model from the first migration.
- Login limits: allauth's defaults (5 wrong passwords per email per 5 min, 10 per IP per min) also cover the Django admin (`users/admin_login.py`). They and DRF's throttles live in a shared database cache (`CACHES`, table created by migration `users.0002`), and the client IP is the last `X-Forwarded-For` entry (`TRUSTED_PROXY_COUNT`, default 1 = the host nginx).
- Push notifications via **kvn-notify** (https://kevinp260.github.io/kvn-notify/), in `worker` dispatch mode: every notification type is declared in `backend/notifications/notification_types.py` and sent with `notify(users, "<type>", context)`; users switch types on/off in Settings. Background work runs in two plain loop containers, no Celery or Redis: `notify-worker` (`manage.py notify_worker`, sends queued pushes with retries) and `reminders` (`manage.py run_reminders`, queues event reminders and result nudges every `REMINDER_CHECK_INTERVAL_MINUTES`).
