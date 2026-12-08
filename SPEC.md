# Growth Hub v2 — Phase 1 build spec

Written 8 Dec 2026 (IST). Read CLAUDE.md first: it has the working rules. This file says what to build.

**Since launch:** the owner has changed some of this (dark only, no "open:" line, no "More", a leaner habit list, a new look). Where DECISIONS.md and this spec differ, DECISIONS.md wins.

## 1. The product

Growth Hub is a private daily log. Each day the owner records sleep, training, food, focused work and a one-line win, and gets a score out of 10. He opens it from a Home Screen icon on his iPhone or a bookmark in Chrome on his MacBook. A full day takes under a minute of tapping, split across a morning and an evening visit.

The database is done and tested: `supabase/migrations/0001_core.sql`, with 64 tests in `supabase/tests`. Phase 1 is the web app on top of it, deployed to GitHub Pages.

Later, not now: fortnight and month comparisons, planner and goals in the app, reminders, and possibly other users. Phase 1 must not block those, which is why everything is per user and habits are data.

## 2. Why v1 stopped, and the rules that follow

v1 was a Notion database plus a 58-field form that ran on the laptop. The owner logged 81 days in a row, then stopped completely in the first busy month: the form cost too much on a busy day, and it needed the laptop. Everything below exists to keep the daily cost tiny on a phone.

1. **Phone first.** Design for a 390 px iPhone screen used with one thumb. The Mac is the same page, wider.
2. **Every tap saves itself.** There is no Save button.
3. **A suggestion is never saved until tapped** (the usual wake time, yesterday's weight). v1 saved pre-filled values as if real, which inflated the score.
4. **Typing is optional and short:** one line for the day's win, and optional one-line meal notes. Everything else is taps.
5. **Habits are data.** Adding, hiding, renaming and reordering happen in Settings, with no deploy.
6. **The server owns the score.** The app shows what Postgres returns and never calculates a score. v1 had two implementations of the score and they drifted apart four times.

## 3. Architecture

```text
# ILLUSTRATION — DO NOT RUN
iPhone (Home Screen web app) ─┐
Mac (Chrome bookmark)        ─┴─ HTTPS ─> GitHub Pages: static PWA (React + TypeScript + Vite)
                                              │ supabase-js, publishable key
                                              ▼
                                  Supabase, Mumbai region, free plan
                                  ├─ Auth: email + password, sign-ups off
                                  └─ Postgres with row level security
                                      ├─ RPC: bootstrap_user · set_entry · set_day_type
                                      └─ trigger scores each day from dated rules
```

| Part | Choice |
|---|---|
| UI | React with TypeScript (strict), Vite — current stable versions |
| Data | `@supabase/supabase-js` v2 |
| Offline shell | `vite-plugin-pwa` (generated service worker, precached shell) |
| Tests | Vitest and Testing Library; pytest for SQL (already written) |
| Hosting | GitHub Pages, deployed by GitHub Actions |
| Styling | Plain CSS with design tokens in one file; no CSS framework |

**Config.** `config/supabase.public.json` holds the project URL and the publishable key. Both are public by design; row level security protects the data. If either value still starts with `REPLACE_`, the app shows a "Not configured yet" screen instead of failing.

**Paths.** Vite `base: './'`. No URL routes: the three tabs are app state, so refreshing any screen on GitHub Pages never returns a 404.

## 4. Database contract

Already built. Don't change it from the app side; a needed change means a new migration (see CLAUDE.md).

### Tables the app reads

Every table is restricted to the signed-in user's own rows.

| Table | Use |
|---|---|
| `habits` | What to render: `key`, `label`, `section`, `input_type`, `options`, `unit`, `step`, `min_value`, `max_value`, `show_when`, `polarity`, `placement` (`daily` or `more`), `sort_order`, `archived` |
| `day_logs` | One row per logged day: `day_type`, `data` (`{habit_key: value}`), `score`, `score_breakdown` |
| `score_rules` | Rule labels and points, for the meter on a day that has no row yet |
| `profiles` | `timezone` |

The app may also insert habits, and update a habit's `label`, `section`, `placement`, `sort_order`, `archived`, `options`, `unit`, `step`, `min_value`, `max_value`, `show_when` and `polarity` directly; column grants allow exactly these. Never `key` or `input_type`.

### Functions the app calls

| Call | When | Returns |
|---|---|---|
| `bootstrap_user(p_timezone)` | After every sign-in. Pass `Intl.DateTimeFormat().resolvedOptions().timeZone`. | `{timezone, habits, rules}` |
| `set_entry(p_date, p_key, p_value)` | Every edit | The whole day row with a fresh `score` and `score_breakdown`, or null when clearing a value on a day with no row |
| `set_day_type(p_date, p_day_type)` | Day-type tap, or before the day's first edit | The day row |

Errors to handle:

| SQLSTATE | Meaning | App behaviour |
|---|---|---|
| `22023` | Invalid value or date | Show the server's message as it is; drop the edit |
| `23514` | Invalid day type | Same |
| `28000` | Not signed in | Keep queued edits, show sign-in |
| `42501` | Permission denied — a bug | Show it in full; don't retry |

### Value formats

| input_type | `p_value` | Clears it |
|---|---|---|
| check | `true` | `false` or null |
| number, stepper | a number within `min_value`..`max_value` | null |
| rating | a whole number within the range | null |
| select | one of `options` | null |
| multi | an array from `options` (the server removes duplicates and orders them) | `[]` or null |
| text | a string, at most 500 characters (the server trims it) | `""` or null |
| time | `"HH:MM"`, 24-hour | null |

### Rules carried by the data

- **Sections** appear in the order of their lowest `sort_order`; habits within a section in `sort_order`. Archived habits are hidden.
- **show_when:** render the habit only once any listed key has a value (true, non-empty text, a number, or a non-empty list). A hidden habit keeps its saved value.
- **polarity:** `bad` habits (junk food, alcohol, social media, stress) use the warning colour when ticked or high; `good` habits use the accent colour; `neutral` stays plain.
- **placement:** `daily` habits are in the main list; `more` habits sit in a collapsed "More (N)" group at the end.
- **Scoring:** use `score` and `score_breakdown` from the row. Each breakdown item is `{slot, label, points, met}`. Slots 1–10 are the meter's segments, and one slot can hold two 0.5-point rules.

## 5. Screens

A bottom tab bar: **Today · History · Settings**.

### 5.1 Sign in

Email and password (`signInWithPassword`). No sign-up link: sign-ups are off. Show the server's error text. The session persists, so the owner signs in once per device.

### 5.2 Today

```text
# ILLUSTRATION — DO NOT RUN
┌────────────────────────────────────┐
│ TUESDAY                  ◀ 8 Dec ▶ │  weekday in spaced capitals; arrows step one day
│ ● TODAY                   synced ✓ │  TODAY green · YESTERDAY red if not logged · TOMORROW blue
│ [WFH] Weekend  Field  Sick  Vac    │  day type
│ ■■■■■▣□□□□          5.5 / 10       │  10 segments; ▣ = one half met
│ open: Stretching · Knees · Win …   │  unmet rule labels on one line
├────────────────────────────────────┤
│ MORNING                            │
│ Slept at   [ 23:40 ✓ ]   change    │  suggestion chip, saved only when tapped
│ Woke at    [ 06:50 ✓ ]   change    │
│ Sleep quality   1  2  3  4  5      │
│ Weight     [ 78.4    ] kg          │  placeholder is the last value, not saved
│ (Sunlight ½) (Stretching ½) …      │  toggle chips; scored ones show their points
├────────────────────────────────────┤
│ TRAINING · PRACTICE · FOOD · WORK  │
│ EVENING   Biggest win [__________] │
│ ▸ More (8)                         │
└────────────────────────────────────┘
```

**Header and date**
- The weekday in large spaced capitals; the date beside it. ◀ and ▶ step one day; tapping the date opens a native date picker. Nothing after tomorrow.
- A relative tag under it: TODAY in green; YESTERDAY in red while it has no row, plain once logged; TOMORROW in blue; other days plain.
- Dates are local calendar dates from the device clock, built from local parts as `YYYY-MM-DD`. Never use `toISOString()` for a date: at 00:30 IST it returns yesterday.

**Day type**
- A segmented control: WFH · Weekend · Field Day · Sick · Vacation.
- When the day has no `day_type`, default to Weekend on Saturday and Sunday and WFH otherwise. Show the default selected but dimmed, marked "auto". Save it with `set_day_type` just before the day's first `set_entry`, or as soon as it's tapped.

**Meter**
- Ten segments for slots 1–10: full when all the slot's points are met, half when half are, empty otherwise. The total beside it, as `7.5 / 10` (a decimal only when needed).
- Below it: `open:` followed by the labels of unmet rules joined by ` · `. When everything is met: `Full day.`
- For a day with no row, build the empty meter from the `score_rules` in force on that date.

**Inputs**

| Type | Control | Saves |
|---|---|---|
| check | Toggle chip; scored chips show `½` or `1` | On tap |
| time | Suggestion chip such as `06:50 ✓`, plus a native time input | When the chip or a new time is tapped |
| number | Text field with `inputmode="decimal"` (numeric for whole units) and the unit after it | On blur or Enter, and 800 ms after typing stops |
| stepper | − value + using the habit's step; the first + from empty gives one step | 400 ms after the last tap |
| rating | Five targets 1–5, each at least 44 px; tap the selected one again to clear | On tap |
| select | Segmented buttons; tap the selected one again to clear | On tap |
| multi | Wrapping chips | On tap |
| text | One-line input, 500 characters, with the hint "Tip: tap the mic on the keyboard to dictate" | On blur, and 1 s after typing stops |

**Suggestions** (never saved until tapped)
- Times: the median of that key over the last 14 logged days; with no history, 23:00 for `sleep_time` and 06:30 for `wake_time`.
- Number fields: the last logged value, shown as the placeholder.

### 5.3 History

- The last 30 days, newest first: weekday and date, a day-type pill, the score, and a 10-dot mini meter.
- A past day with no row shows "not logged" in red. Tapping any day opens Today on that date.
- At the top, the current logging streak: "Logged 5 days in a row".

### 5.4 Settings

- **Habits**, grouped by section. Tap a label to rename it; a Daily ⇄ More switch; ▲ and ▼ to reorder within the section (rewrite `sort_order`); Archive and Unarchive, with archived habits listed at the bottom. No deleting.
- **Add habit:** label, section (an existing one or a new one), type (check, number, stepper, rating, select, text, time), plus unit, options or range as the type needs. The key is a slug of the label (`cold_shower`), with `_2` and so on if it's taken. Ratings default to 1–5. New habits aren't scored.
- **Scoring**, read-only: the rules in force today, grouped by slot, with the note: "To change scoring, ask Claude — for example, 'move the wake target to 7:30 from tomorrow'. Past days keep the score they earned."
- **Account:** the signed-in email, and Sign out.
- **Footer:** `Version abc1234 · built 08 Dec 2026, 18:05 IST`.

## 6. Sync and offline

The owner logs on trains and with patchy coverage. An edit must never be lost.

- Every edit goes into a queue in localStorage (`gh:queue:v1`) keyed `date|key`, so a newer value for a field replaces an older one still waiting. The day type uses `date|__day_type`.
- Flush in order. On success, remove the item and store the returned day row in the local cache. On `22023` or `23514`, remove the item and show the server's message. On a network error or a 5xx, keep it and retry after 2 s, 5 s and 15 s, then every 60 s; also flush on the `online` event and whenever the app regains focus. On `28000`, keep the queue, show sign-in, and flush after signing in.
- Show each day as the cached server row with any queued values applied on top.
- Cache the habits, the rules and the last 14 day rows, so the app opens and works with no signal.
- A sync chip in the header: `synced ✓` · `3 waiting` · `offline · 3 waiting` · `error · tap for details`.

## 7. PWA and iOS

- Web app manifest: name and short name "Growth Hub", `display: standalone`, `start_url` and `scope` set to `./`, theme and background colours, 192 px and 512 px icons, and a 180 px `apple-touch-icon` PNG.
- iOS meta tags: `apple-mobile-web-app-capable`, status bar style `black-translucent`, and `viewport-fit=cover`, with padding for the safe areas.
- The service worker precaches the app shell, so the app opens offline. When a new version is ready, show "Update ready · tap to refresh" and apply it automatically on the next cold start. Never reload in the middle of an edit.
- Follow `prefers-color-scheme`. No horizontal scrolling at 375 px. Tap targets at least 44 px.

## 8. Look and feel

Dark first, with light supported. A calm graphite background; one green accent for done and good; a warm red for ticked bad habits and an unlogged yesterday; blue for tomorrow. The weekday in large letter-spaced capitals. Numbers in a monospace face. System fonts only. Nothing decorative, everything reachable with a thumb.

## 9. Quality bar

- Unit tests: queue coalescing and retries, merging the cache with queued edits, local-date helpers, the time-suggestion median, slugs, the meter from a breakdown, `show_when`, and the default day type.
- One component test that renders Today from fixture data.
- The SQL suite keeps running in CI.
- CI runs typecheck, lint, unit tests and the SQL tests. The deploy job runs only on `main` after all of them pass, then fetches the live URL and fails unless it returns HTTP 200 with the app's root element.
- No end-to-end tests against the real project: by design, the build has no account credentials.

## 10. Milestones

Deploy each one as it's done.

1. **M1, usable tonight (8 Dec, IST):** config, sign-in, bootstrap, Today with every input type, saving while online, the meter, day type, date arrows, and the GitHub Pages pipeline.
2. **M2:** the offline queue, the service worker, the version stamp and the update chip.
3. **M3:** History and Settings.
4. **M4:** polish, an accessibility pass, a README with screenshots of fixture data only, and the acceptance checklist ticked in DECISIONS.md.

## 11. Acceptance checklist

- [ ] The Pages URL loads in Safari on iPhone and installs to the Home Screen as a standalone app.
- [ ] Sign-in works, and a wrong password shows a clear message.
- [ ] The first sign-in creates the starter habits; later sign-ins don't duplicate them.
- [ ] Every input type saves, survives a reload, and updates the meter from the server's response.
- [ ] Suggested times and weights aren't saved until tapped.
- [ ] The day type defaults correctly and is saved with the day's first edit.
- [ ] In airplane mode, edits queue and show "offline · N waiting", then all arrive after reconnecting, including after closing and reopening the app.
- [ ] History shows the last 30 days, with unlogged past days in red.
- [ ] Settings can rename, reorder, move to More, archive, and add every habit type, and new habits appear on Today without a deploy.
- [ ] Settings shows the version and the build time in IST.
- [ ] No horizontal scrolling at 375 px; light and dark both readable.
- [ ] CI is green, and the repo holds no secrets or personal data.

## 12. Not in Phase 1

See BACKLOG.md: insights and comparisons, planner and goals, a rules editor, reminders, Strava, and anything for other users.

## Appendix: starter habits and scoring

The starter template is `seed_starter` in the migration: 56 habits in six sections (Morning, Training, Practice, Food, Work & learning, Evening). Placement came from v1 usage. Anything that scores, anything filled on at least 70% of v1 days and anything ticked on at least 10% of them is on the daily list, and bad habits always are. Business post stays daily during the HexaHang launch, and meal notes sit beside their meal. The rest is under More.

| Slot | Rule | Points |
|---|---|---|
| 1 | Woke at 08:00 or earlier | 1 |
| 2 | Morning sunlight · Stretching | ½ + ½ |
| 3 | Meditation · Deep breathing | ½ + ½ |
| 4 | Gym or Running or Football | 1 |
| 5 | Terrace workout or Mobility · Knees ticked in "Worked on" | ½ + ½ |
| 6 | Face exercises · Vocal training | ½ + ½ |
| 7 | Protein goal · Sugar free or Dairy free | ½ + ½ |
| 8 | Book reading or Podcast | 1 |
| 9 | Focused hours, FDE + HexaHang + other, at least 3 | 1 |
| 10 | Biggest win written | 1 |
