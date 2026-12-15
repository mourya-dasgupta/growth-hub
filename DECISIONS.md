# Decisions

Newest first. Each entry says what was decided, why, and how to undo it. Dates and times are IST.

**Needs applying:** nothing. `0002_bedtime_rule_and_revised_scoring.sql` was applied by the owner on 15 Dec 2026 (decision 50); `0001_core.sql` during setup.

## 9 Dec 2026: the revised score, from 15 Dec 2026 (the owner's choices)

50. **The score from 15 Dec 2026**, agreed with the owner over three messages. Each line is one meter segment:

    | # | Points | Earned when |
    |---|---|---|
    | 1 | ½ + ½ | Asleep by 23:30 · Wake by 6:30 |
    | 2 | ½ + ½ | Sunlight · Bed stretching |
    | 3 | 1 | Gym |
    | 4 | 1 | Cardio: Run, HIIT, Football or Terrace workout |
    | 5 | 1 | Core or Quads |
    | 6 | ½ + ½ | Face exercises · Vocal training |
    | 7 | ½ + ½ | Protein goal · Sugar free or Dairy free |
    | 8 | 1 | Book reading or Podcast |
    | 9 | 1 | FDE + HexaHang add up to 4 hrs or more (HH Socials doesn't count) |
    | 10 | 1 | Biggest win written |

    No longer scored from then: Meditation and Deep breathing ("remove points for mind for now"), Knees, Mobility and Other hours. Days up to 14 Dec keep the score they earned. Ratings, bad habits and the other trackers stay unscored on purpose: ratings record feelings, not actions, and the database can only add points, so a point for *not* ticking junk food would reward blank days. *Undo:* a later dated change through `revise_rule`, or a 0003 migration.
51. **A new rule kind, `bedtime_lte`,** for "Asleep by". The day turns at noon, so 00:30 is later than 23:30, where an ordinary time comparison would call it earlier; 23:30 itself counts. A "bedtime" between noon and the cutoff (say 13:00) counts as early, which no real bedtime will hit.
52. **`apply_scoring_v2(user)` makes the change:** it retires every rule in force on 14 Dec, adds the 14 new rules from 15 Dec, and re-scores any day already logged from the 15th. Applying 0002 runs it for every existing account (only the owner's), and running the file again changes nothing. Clients can't call it. **If the owner's account is ever re-created**, sign-in seeds the starter rules again; run `select public.apply_scoring_v2('<new user id>');` once afterwards (and the app re-applies its habit tidy by itself).
53. **`prepare_v1_import` is fixed for this:** it now re-dates the focus rule that is in force on the cutover date rather than the current one. Without the fix, importing v1 history after this change would have given v1 days two slot-9 rules (a possible 11/10). Tested: v1 days still score the v1 way.
54. **Settings → Scoring also lists rules saved to start later** ("From Tue 15 Dec"), so the change can be checked as soon as 0002 is applied, before it takes effect.

## 8 Dec 2026: Settings explains the scoring

49. **Settings → Scoring is now the first card**, and it explains each rule in the owner's current habit names ("Gym, Run or Football ticked", "FDE + HexaHang + Other (archived) add up to 3 hrs or more"). It flags archived habits that a rule still counts, and lists the habits on Today that don't score. It only describes the rules: whether a rule is met is still decided by Postgres (rule 3). *Undo:* `src/lib/rules.ts` and `Scoring` in `src/screens/Settings.tsx`.

## 8 Dec 2026: second round of habit changes (owner's request)

46. **A second one-time step, applied by the app like the first** (`planHabitLayoutB` in `src/lib/habitLayout.ts`; adding Quads marks it done). It archives Nap, Workout (min) and Other (hrs); brings back the Productivity rating (Evening, after Stress) and Post-meal walk (Nutrition, with the good ticks); and adds **Core** and **Quads** as Training ticks, which also reveal "Worked on". How the request was read: "today's workout" is the Workout (min) box that appears when a training is ticked (not Terrace workout, which the owner had just asked to keep); "post-meal work" is Post-meal walk; "productivity" in Evening is the existing 1–5 Productivity rating. *Undo:* ask Claude to unarchive or archive.
47. **Settings lists only the habits Today uses.** The owner asked to clear the options the app doesn't use, so the Archived list is gone. Archived habits stay in the database with their data, and Claude can bring one back. Archiving now asks for confirmation, since nothing on screen can undo it. *Undo:* the git history of `HabitsEditor` in `src/screens/Settings.tsx`.
48. **Scoring is still unchanged, so check this:** "Focused 3h+" now in practice counts FDE + HexaHang only (Other is archived, and HH Socials isn't in the rule); Core, Quads, Post-meal walk and the Productivity rating don't score. The owner will decide points separately.

## 8 Dec 2026: a leaner, more colourful Today (owner's request)

The owner asked, after first use: dark only; more colour and a 2026 "premium" feel; no "open:" line; no points on chips; one tap for times; a trendier rating; a tidier habit list; no "More". These override SPEC.md where they differ.

35. **Dark only.** The light theme and `prefers-color-scheme` handling are gone. *Undo:* restore the light block in `src/styles/tokens.css` (git history).
36. **Look, from a search of 2026 design trends:** near-black (not pure black) background with a faint aurora; one colour-coded card per section (Morning amber, Training coral, Nutrition green, Productivity violet, Evening indigo), each with an icon (lucide, ISC licence); ticked chips fill with the section's gradient and a check; bad habits fill rose; day types have their own colours; the meter runs cyan → green → lime; the tab bar is a floating glass capsule like iOS 26's. All text is at least 4.5:1 (WCAG AA). *Undo:* `src/styles/app.css`, `src/lib/theme.ts`.
37. **Fonts:** Geist and Geist Mono (SIL OFL), Latin files only (about 52 KB), bundled and precached so they work offline. This replaces SPEC 8's "system fonts only", at the owner's request. *Undo:* remove `src/styles/fonts.css` and the two `@fontsource-variable` packages; the stacks fall back to the system font.
38. **Ratings are a five-face scale** (😣 🙁 😐 🙂 😄, Awful → Great), colour-coded red → green with the chosen word under the label; the search found this is what mood apps use. A bad-polarity rating (Stress) runs 😌 → 😫 and green → red. Ratings with another range show numbers. *Undo:* `RatingRow` in `src/components/HabitInputs.tsx`.
39. **Removed from Today:** the "open:" line, the ½/1 points on chips, and the "More" group (`placement` is now ignored; Settings has no Daily ⇄ More switch). The meter and score stay. *Undo:* git history of `src/screens/Today.tsx`.
40. **Times are one tile:** it shows the suggested time, dimmed. Tapping it opens the native picker at that time, and closing the picker saves whatever it shows, changed or not; the time turns green. No "change", ✓ or ×. **An untouched suggestion is still not saved** (CLAUDE.md rule 5: v1 saved defaults as real data, and "Wake by 8:00" would score every day). Tabbing past with a keyboard saves nothing. To clear a time, use the picker's own clear. *Undo:* `TimeTile`.
41. **Compact layout:** times, numbers and steppers sit side by side in tiles (three across, or two with a stepper); units go in brackets ("Weight (kg)", "FDE (hrs)"); meals are one row each with an inline segmented choice, with the note field only after a meal is chosen; each card shows a tally of filled habits ("3/8"), which counts entries and has nothing to do with the score.
42. **The habit tidy is applied once by the app**, through the same column grants Settings uses (labels, sections, order, units, `show_when`, archive, insert), not by SQL against the live project (rule 2). It runs after the first successful load, stops at the first error and shows it in the sync chip, and its last step adds HIIT, which marks it done. The changes: Morning sunlight → Sunlight, Stretching → Bed stretching, Running → Run, Focused · FDE/HexaHang/other → FDE/HexaHang/Other, with units "hrs"; Food → Nutrition (ticks above the meals, Water last); Work & learning → Productivity; Face exercises and Vocal training move to Training; Weight sits beside the sleep times; new **HIIT** (Training) and **HH Socials** (Productivity, hours); archived: Vitamins, Mobility and the eight "More" habits (Indoor sport, Energise drill, Music, Post-meal walk, Startup stories, Focus, Productivity, Biggest challenge). Keys never change and day data isn't touched. *Undo:* Settings → Archived → unarchive; rename in Settings.
43. **Scoring is unchanged, so check this:** HIIT and HH Socials don't score yet (new habits never do), and slot 5's "Terrace or mobility" now effectively means Terrace, since Mobility is archived. The owner said he'll decide on points separately; that's a `revise_rule` through a Claude chat with the Supabase connector (CLAUDE.md, "Changing scoring").
44. **Haptics:** a light tap on toggles: `navigator.vibrate` on Android, and on iPhone (iOS 18+) the known trick of toggling a hidden switch-style checkbox. Unsupported devices do nothing. *Undo:* `src/lib/haptics.ts`.
45. **A rendering error now shows a full-screen message** with the error text, Reload and Sign out, instead of a blank page (rule 6).

## 8 Dec 2026: sign-in help after "invalid credentials"

34. **The owner's first sign-in failed with "Invalid login credentials".** Supabase gives that only when no user in the project matches the email and password; a bad key or an unconfirmed user gives a different message, so the app was reaching the right project. Build sessions can't see the project's users (rule 2), so the sign-in screen now names the project it signs in to, has a Show password toggle, turns off autocorrect on both fields, and under that error explains the usual causes (a typo, a user in another project, or an invited user who has no password yet). *Undo:* `src/screens/SignIn.tsx`.

## Acceptance checklist (SPEC 11), 8 Dec 2026

Ticked items were checked in this build session: by unit tests, the SQL suite, CI, or the built app in Chromium with Supabase answered from fixture data (the build has no account credentials, by design). Items marked **owner** need your iPhone or your account; please confirm them.

- [ ] **owner:** The Pages URL loads in Safari on iPhone and installs to the Home Screen as a standalone app. *Checked here:* the deploy check got HTTP 200 with the root element and the build stamp; the manifest (standalone, `./` scope, 192/512 icons), the 180 px apple-touch-icon and the iOS meta tags are in the build.
- [x] Sign-in works, and a wrong password shows a clear message ("Wrong email or password." plus the server's full text). *Owner:* sign in with the real account once.
- [x] The first sign-in creates the starter habits; later sign-ins don't duplicate them (`bootstrap_user` runs after every sign-in; the SQL test `test_bootstrap_seeds_once_and_scores_out_of_ten`).
- [x] Every input type saves through the queue, survives a reload (localStorage queue and cache), and the meter shows the server's returned `score` and `score_breakdown`. *Owner:* tick something and watch the meter update.
- [x] Suggested times and weights aren't saved until tapped (component tests; time suggestions are a median over the last 14 logged days).
- [x] The day type defaults correctly (Weekend on Sat/Sun, else WFH, shown as "auto") and is saved just before the day's first edit (component test; browser check saw `set_day_type` sent before the first `set_entry`).
- [x] In airplane mode, edits queue and show "offline · N waiting", then all arrive after reconnecting, including after reopening the app (Chromium offline run: 3 edits, a reload while offline, all 3 sent in order on reconnect). *Owner:* repeat once on the iPhone.
- [x] History shows the last 30 days, with unlogged past days in red.
- [x] Settings can rename, reorder, move to More, archive, and add every habit type; new habits appear on Today without a deploy (they're rows in `habits`, read at start-up and updated in place).
- [x] Settings shows the version and the build time in IST (`Version abc1234 · built 08 Dec 2026, 18:05 IST`).
- [x] No horizontal scrolling at 375 px (checked on every screenshot); readable (all text at least 4.5:1). Dark only since the owner's 8 Dec request (decision 35).
- [x] CI is green, and the repo holds no secrets or personal data (only the public URL and publishable key; fixtures are made up).

## 8 Dec 2026: M4 (polish and accessibility)

30. **Contrast:** every text colour in both themes is at least 4.5:1 against its background (WCAG AA); the light theme's green, red, blue and faint grey were darkened to get there.
31. **The weekday scales with the screen** (20–30 px) so WEDNESDAY fits at 375 px with the date arrows.
32. **Fixed before release:** the native time picker was remounted (and closed on iPhone) as soon as its value changed; and a refresh that started before a save finished could overwrite the newer row. Both have tests.
33. **The sync details sheet** takes focus when opened, closes with Escape, and returns focus to the chip. A failed save is also announced to screen readers.

## 8 Dec 2026: M3 (History and Settings)

26. **History:** the 30 days ending today. A day with edits still waiting shows "waiting"; a past day the app has no data for yet (never loaded online) shows "?" rather than a false "not logged". The streak counts back from today, or from yesterday while today isn't logged; a streak that reaches the oldest loaded day shows as "35+".
27. **Settings changes are online only**, not queued: they're rare, and a failure shows in the sync chip with the server's full message. Day edits remain the only queued writes.
28. **Reordering reuses the section's own sort_order values**, so a section never jumps past another; ties are spread by one. Up to two rows are updated per move.
29. **Add habit:** types are shown as Tick, Number, Stepper, Rating, Choice, Text and Time (stored as check, number, stepper, rating, select, text, time). Multi-choice isn't offered, as SPEC lists. New habits go on the daily list, last in their section (a new section goes after the others), with "Counts as" Good/Neutral/Bad for colour. Number defaults to whole units (step 1), a stepper to step 1 from 0, a rating to 1–5. The key is a slug of the name, with _2, _3 if taken, and never changes after.

## 8 Dec 2026: M2 (offline shell and updates)

24. **Updates:** the service worker is generated by vite-plugin-pwa in "prompt" mode. A waiting version is applied by itself only within 8 seconds of opening the app, before any tap and with no field focused (that is the "next cold start"); otherwise the header shows "Update ready · tap to refresh". Tapping it first blurs the focused field, which saves any half-typed value to the queue, then reloads. The app checks for a new version on opening, on returning to the foreground and hourly. *Undo:* `src/lib/pwa.tsx` and `src/lib/updatePolicy.ts`.
25. **The service worker caches only the app shell.** Supabase requests are never cached by it; offline data comes from the app's own cache and queue in localStorage.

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
