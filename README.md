# Matchday

A team manager for amateur football, from 5-a-side to 11-a-side. A coach runs the team; players join with a code and keep their own profile. One API serves the web app now and a mobile app later.

## Why I built it

I play in an amateur football team that takes part in a local league. Organising it ran through group chats: who is coming on Sunday, who plays where, what the score was, who still owes a reply. I built Matchday to put that in one place for the team: tactics, RSVPs, announcements and results.

The team never ended up using it, so it stayed a personal project. It is still a complete, working app, and a good example of how I design and build a backend.

## What it does

- **Teams and roles:** one person can be in several teams, with a team switcher. Coaches and admins run the team; players manage their own profile (number, positions, preferred foot, availability). Players join with a team's six-character code.
- **Schedule and RSVPs:** matches and trainings, with a meet time separate from kick-off, recurring trainings stored as separate events, and attending / maybe / declined answers with a reason. The coach sees who hasn't answered yet.
- **Results:** match scores, with the season record and recent form worked out from them.
- **Tactics board:** pick a format and formation, then drag players on the pitch. Only players who said they're attending can be picked, starters and bench are separate, and a player placed outside their listed positions is highlighted.
- **Ratings:** coaches define the attributes they rate (pace, passing, and so on) and give overall or per-match ratings. Players see only their own.
- **Announcements and comments:** pinned announcements on the home page, and a comment thread on each event.
- **Push notifications:** event reminders and "enter the result" nudges, which each user can switch on or off.

## How it's built

| Part | Stack |
|---|---|
| Backend | Python, Django 6, Django REST Framework, PostgreSQL 16 |
| Sign-in | django-allauth in headless mode: email and password, Google and Apple ready behind configuration |
| Frontend | React 19, TypeScript, Vite, TanStack Query, dnd-kit for the tactics board; installable as a web app |
| Background work | Two plain loop containers, no Celery or Redis: one sends queued pushes with retries, one queues reminders |
| Notifications | [kvn-notify](https://github.com/kevinp260/kvn-notify), my own Django package for in-app and Web Push notifications |
| Deployment | Docker Compose, one container per service, behind nginx; frontend at `/`, API under `/api` on the same domain |

Design choices worth a look:

- **API first.** Every screen reads and writes JSON over `/api`, so a mobile app can use the same endpoints.
- **Team scoping on the server.** Every query is limited to the teams the user belongs to. A team you're not in answers 404, not 403, so its existence isn't confirmed. Role checks guard every write.
- **One model per idea.** Matches and trainings share one `Event` model with nullable match fields. One `Rating` table holds both attribute scores and single match marks, told apart by a nullable attribute.
- **Stored coordinates on the tactics board.** The formation only places players to start with; the coach can then move anyone anywhere, and the exact positions are saved.
- **Rate limits.** Login, join codes and the API are throttled, using the real client IP behind the proxy.

The full design and the decisions behind it are in [AGENTS.md](AGENTS.md). The review of security and reliability is in [docs/REVIEW.md](docs/REVIEW.md).

## Running it locally

You need Docker.

```sh
cp .env.example .env
make up          # database, backend, notification worker, reminders
make migrate
make superuser
```

The API runs on http://localhost:8001. Start the frontend from `frontend/` with `npm install` and `npm run dev` (http://localhost:5173). `make help` lists every command, and `make test` runs the backend tests.

## Licence

Copyright © Kevin Piranjani. All rights reserved. The code is shared to show my work; please don't reuse it without asking.
