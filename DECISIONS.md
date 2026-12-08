# Decisions

Newest first. Each entry says what was decided, why, and how to undo it. Dates and times are IST.

**Needs applying:** nothing. (`0001_core.sql` is applied during setup.)

## 8 Dec 2026: Phase 1 build (M1)

12. **Each milestone reaches `main` by a fast-forward push from the build branch, after CI passes there.** The owner asked for M1 live on GitHub Pages without being asked anything, and the deploy runs only from `main`. CI now also runs on `claude/**` branches so a commit is checked before it reaches `main`. *Undo:* protect `main` and merge through pull requests instead.
13. **TypeScript 6.0, not 7.** TypeScript 7 is the current release, but typescript-eslint supports only up to 6.0, and the spec asks for lint in CI. *Undo:* move to 7 when typescript-eslint supports it.
14. **The offline queue came with M1.** Every edit already goes through `gh:queue:v1` and the sync engine, because a "save while online" path would have been thrown away a milestone later. *Undo:* none needed.
15. **Errors other than 22023, 23514, 28000, network and 5xx stop the queue** (42501 included) and show in full under the sync chip, with "Try again now" and "Discard that edit". SPEC says "don't retry" for 42501; stopping rather than dropping keeps the rule that an edit is never lost silently. *Undo:* classify 42501 as `drop` in `src/lib/errors.ts`.
16. **A missing session counts as not signed in (28000).** Signed out, PostgREST runs as `anon`, which can't execute `set_entry` and would answer 42501. The app checks for a session before sending, and treats PostgREST's JWT errors (PGRST301–303, HTTP 401) the same way. *Undo:* `src/lib/api.ts` `send()` and `classify()`.
17. **The default day type is saved whenever a day has none at its first non-clearing edit** (not only a day with no row), and the day type can't be cleared from the app, only changed. *Undo:* `Store.setEntry` in `src/lib/store.ts`.
18. **Bad-polarity colour:** a ticked bad check, a selected bad rating, and a filled bad number or stepper use the warning colour. "High" isn't defined further. Neutral selects and the "Worked on" chips use the plain/accent styles. *Undo:* `.bad` styles in `src/styles/app.css`.
19. **Day type labels are short on the control** (WFH · Weekend · Field · Sick · Vac) to fit 375 px; screen readers get the full names. The saved values are the full ones.
20. **Stepper: − at the minimum clears the value**, and − is disabled when empty. **Time:** a saved time shows as a chip that opens the native picker when tapped, with × to clear.
21. **Offline cache:** habits, rules, the last 35 days and the 14 most recent rows (`gh:cache:v1`), a superset of SPEC's "last 14 day rows", so History also works offline without calling an unfetched day "not logged".
22. **Screenshots and fixtures come from the real migration.** `scripts/make-fixtures.py` scores made-up days in a throwaway local Postgres; `scripts/screenshots.mjs` serves the built app with every Supabase request answered from that file. Nothing touches the live project.
23. **The deploy check also confirms the build:** the live page must return 200, contain `<div id="root">` and carry `<meta name="build">` with this commit's short SHA (retried for up to 5 minutes while Pages updates).

## 8 Dec 2026: starting v2

1. **Supabase, not Notion, Obsidian or NotebookLM.** A web page can write to Supabase directly, with sign-in and row level security. NotebookLM and Obsidian can't act as a database behind a web page, and Notion would need a server to hold its secret key. Free plan, Mumbai region. *Undo:* the data exports as SQL or CSV.
2. **GitHub Pages from a public repository.** Free, HTTPS, no server to run. The repository holds code only; personal data never enters it. *Undo:* any static host works, such as Cloudflare Pages or Netlify.
3. **Email and password; the owner's account made in the Supabase dashboard; public sign-ups off.** This avoids magic links, which on iOS open in Safari instead of the Home Screen app. *Undo:* turn sign-ups on when there are other users.
4. **One row per day, with a JSON `data` object keyed by habit key.** One atomic upsert per tap, a new habit needs no schema change, and labels can be renamed freely.
5. **Scoring lives in Postgres:** a trigger plus dated `score_rules`. There's one implementation, so it can't drift, and a rule change starts on a date so past days keep the score they earned. *Undo:* `revise_rule` with a later date, or retire a rule.
6. **Focused hours replace Deep work, Upskilling and Business hours.** Three steppers (FDE, HexaHang, other), and the focus point counts all three from 8 Dec 2026, so HexaHang deep work now counts. v1 days keep v1's rule (Deep work plus Upskilling only) through a dated rule. *Undo:* `revise_rule` on "Focused 3h+" to drop `focus_hexahang_hrs`.
7. **Knees comes from "Worked on".** The Knees half of slot 5 is met when Knees is ticked in that multi-select, not by a separate habit.
8. **A tick stores only `true`.** Unticking removes the key. "Not ticked" and "not logged" are told apart by whether the day has a row.
9. **Suggestions never count until tapped.** v1 saved pre-filled times as real ones.
10. **Placement from v1 usage.** Scored, filled on 70% or more of v1 days, or ticked on 10% or more: on the daily list. Bad habits are always there, Business post stays daily during the HexaHang launch, and meal notes sit beside their meal. The rest goes under More.
11. **A gate before Phase 2.** Nothing from BACKLOG.md starts until 18 of the first 21 days from 1 Jan 2027 are logged, checked on 21 Jan 2027.
