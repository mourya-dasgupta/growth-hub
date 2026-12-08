# Growth Hub

A private, phone-first daily log: sleep, training, food, focused work and one line about the day, scored out of 10. It installs to the iPhone Home Screen, works offline, and runs on Supabase.

- **Under a minute a day, in taps,** across a morning and an evening visit. Every tap saves itself, and edits made with no signal sync later.
- **Habits are data.** Add, rename, hide and reorder them in the app, with no deploy.
- **The score is computed in Postgres from dated rules,** so changing a rule never rewrites the score an earlier day earned.
- **Row level security on every table.** Clients can only read their own rows and can only write through validating database functions.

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
| `src/` | The app |
| `SPEC.md` | What Phase 1 builds |
| `DECISIONS.md` | Why things are the way they are |
| `BACKLOG.md` | What comes later |

## Database tests

```bash
pip install -r supabase/tests/requirements.txt
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres pytest -q supabase/tests
```

See `supabase/tests/README.md` for a one-line Docker Postgres.

## Status

Phase 1 in progress, December 2026.
