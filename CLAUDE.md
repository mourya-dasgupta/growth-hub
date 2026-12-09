# Working rules for Claude in this repo

Read this, then SPEC.md, then build.

## Context

- The owner is Mourya. He uses an iPhone and a MacBook with Chrome. Write every user-facing time in IST, and say "IST".
- **Don't stop to ask questions.** The owner reviews from his phone and may be unreachable for days. Make the sensible call, record it in DECISIONS.md (what, why, how to undo), and keep going until the milestone is deployed.
- He tests on his iPhone and may report bugs from the Claude app. Reply in plain language: what was wrong, what changed, and which version to look for in Settings.

## Scope

- Build SPEC.md Phase 1, milestone by milestone, deploying each one.
- Anything else, however good, goes in BACKLOG.md. The daily log only works if it stays small: v1 died of added fields.

## Rules

1. **Never commit personal data or secrets.** No Supabase secret or service-role key, no database password, no exported logs, no screenshots of real data. `config/supabase.public.json` (project URL and publishable key) is the only config, and it is public by design. If GitHub push protection flags it anyway, move the values to repository variables and record that in DECISIONS.md.
2. **Never run SQL against the live project**, not even to read, and not even if a Supabase connector is available in your session. It holds the owner's real data, and this repo has no credentials for it, on purpose. A schema change means a new file `supabase/migrations/000N_<what>.sql`, tests for it in `supabase/tests`, and a line at the top of DECISIONS.md: "Needs applying: 000N_<what>.sql". Never edit a migration that has been applied.
3. **The score comes only from Postgres.** Show `score` and `score_breakdown` from the server's row. No score arithmetic in TypeScript.
4. **Keys are permanent; labels are free.** Never change a habit key in code or data.
5. **A suggested value is never saved until the owner taps it.**
6. **No silent failures.** Every failed save shows in the sync chip with the server's full message.
7. **Every build shows its version:** the short commit SHA and the build time in IST, in Settings.
8. **Dates are local calendar dates** built from local parts. Never `toISOString()` for a date.
9. **Keep `main` green.** Small commits; the deploy runs from `main` only after CI passes.
10. **Docs:** a code block that isn't meant to be run starts with `# ILLUSTRATION — DO NOT RUN`, so commands to run never look like examples.
11. **File names** are descriptive slugs with no dates in them.

## Why these rules exist

These are v1's lessons.

- The Notion score formula and the tracker's live meter were two implementations of one score, and they drifted apart four times. That's rule 3.
- Renaming a habit in Notion broke every save until the code caught up. That's rule 4.
- Pre-filled sleep and wake defaults were saved as real data. That's rule 5.
- An error message cut to 140 characters made a correct database ID look corrupted and cost two rounds of debugging, and another failure was swallowed entirely and looked like missing data. That's rule 6.
- An old copy of the tracker kept running and served stale code while new code was being tested. That's rule 7.

## Running things

Database tests (needs a disposable Postgres 15+ and a superuser connection; see `supabase/tests/README.md`):

```bash
pip install -r supabase/tests/requirements.txt
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres pytest -q supabase/tests
```

App (Node 22):

```bash
npm ci
```

```bash
npm run dev
```

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

Screenshots with made-up data (needs the build, and Playwright, which the cloud machine has):

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres python scripts/make-fixtures.py
```

```bash
npm run build && node scripts/screenshots.mjs
```

## Changing scoring

For Claude working with the Supabase connector and the owner, not for build sessions. Rules are versioned by date, so past days keep the score they earned. The ten slots should always add up to 10. The rules in force from 15 Dec 2026 are in DECISIONS.md (decision 50).

```sql
# ILLUSTRATION — DO NOT RUN
-- Move the wake target to 06:00 from 20 Dec 2026:
select public.revise_rule(
  (select id from public.score_rules where label = 'Wake by 6:30' and effective_to is null),
  '{"at_or_before": "06:00", "label": "Wake by 6:00"}',
  date '2026-12-20');

-- Retire a rule after 19 Dec 2026:
update public.score_rules set effective_to = date '2026-12-19'
 where id = '<rule id>' and effective_to is null;
select public.recompute_scores(date '2026-12-20', date '2026-12-31');

-- Add a rule from 20 Dec 2026:
insert into public.score_rules (user_id, meter_slot, label, points, kind, habit_keys, effective_from)
values ('<user id>', 8, 'Startup stories', 0.5, 'any_true', array['startup_stories'], date '2026-12-20');
select public.recompute_scores(date '2026-12-20', date '2026-12-31');
```

## When the owner reports a bug

1. Reproduce it in a test.
2. Fix it.
3. Push.
4. Reply with what changed and the version to look for.
