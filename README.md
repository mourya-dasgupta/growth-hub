# Growth Hub

A private, phone-first daily log: sleep, training, food, focused work and one line about the day, scored out of 10. It installs to the iPhone Home Screen, works offline, and runs on Supabase.

- **Under a minute a day, in taps,** across a morning and an evening visit. Every tap saves itself, and edits made with no signal sync later.
- **Dark, colour-coded and compact:** one card per part of the day, chips for ticks, tiles for times and numbers, a five-face scale for ratings.
- **Habits are data.** Add, rename, hide and reorder them in the app, with no deploy.
- **The score is computed in Postgres from dated rules,** so changing a rule never rewrites the score an earlier day earned.
- **Row level security on every table.** Clients can only read their own rows and can only write through validating database functions.

**Live:** https://mourya-dasgupta.github.io/growth-hub/ (sign-ups are off; it's a private log).

<p>
  <img src="docs/screenshots/today-dark.png" width="240" alt="Today: weekday, date, colour-coded day types, the score with its ten-segment meter, and the Morning card with time tiles, the five-face sleep rating and ticked chips">
  <img src="docs/screenshots/today-new-morning.png" width="240" alt="A new day: suggested times and last weight shown dimmed and unsaved, day type marked auto">
  <img src="docs/screenshots/today-375-scrolled.png" width="240" alt="Training and Nutrition cards on a 375 px screen: workout chips, Worked on, a stepper tile and inline meal choices">
</p>
<p>
  <img src="docs/screenshots/history.png" width="240" alt="History: streak, the last 30 days with colour-coded scores, day types and mini meters, unlogged days in red">
  <img src="docs/screenshots/settings.png" width="240" alt="Settings: habits by section with reorder and archive">
  <img src="docs/screenshots/sign-in.png" width="240" alt="Sign in">
</p>

All screenshots use made-up fixture data (`scripts/fixtures/screenshot-data.json`), scored by the real migration in a throwaway local database.

## Architecture

```text
# ILLUSTRATION — DO NOT RUN
PWA (React + TypeScript, GitHub Pages)
   │ supabase-js
   ▼
Supabase: Auth (email + password) · Postgres + RLS
   ├─ set_entry / set_day_type   validate each value against its habit
   └─ trigger → compute_day_score(rules in force on that date)
```

## Repository

| Path | What it is |
|---|---|
| `supabase/migrations/` | Schema, security and scoring: the source of truth |
| `supabase/tests/` | pytest suite against a real Postgres: security, validation, scoring |
| `src/` | The app: `screens/`, `components/`, and `lib/` (queue, sync, dates, meter, store) |
| `scripts/` | Icons, fixture data and screenshots (`make-fixtures.py`, `screenshots.mjs`) |
| `docs/screenshots/` | Screenshots of fixture data only |
| `SPEC.md` | What Phase 1 builds |
| `DECISIONS.md` | Why things are the way they are |
| `BACKLOG.md` | What comes later |

## App

Node 22.

```bash
npm ci
```

```bash
npm run dev
```

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

CI (`.github/workflows/ci.yml`) runs typecheck, lint, unit tests, the build and the database tests on every push. On `main`, once all pass, it deploys to GitHub Pages and fails unless the live page returns 200 with the app's root element and this commit's build stamp.

## Database tests

```bash
pip install -r supabase/tests/requirements.txt
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres pytest -q supabase/tests
```

See `supabase/tests/README.md` for a one-line Docker Postgres.

## Status

Phase 1 built and deployed, 8 December 2026 (IST): M1–M4. The acceptance checklist is in `DECISIONS.md`.
