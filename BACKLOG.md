# Backlog

Nothing here starts before the gate in DECISIONS.md: 18 of the first 21 days from 1 Jan 2027 logged, checked on 21 Jan 2027.

## Phase 2: insight (from late Jan 2027)

- Compare this fortnight or month with the last: score, days logged, sleep, training days, focused hours by tag, bad-habit counts — all split by day type.
- The monthly planner and goals inside the app, replacing the Notion pages, with the month's plans shown on Today.
- Suggest archiving any habit untouched for 30 days.
- A rules editor in Settings, writing through `revise_rule`.
- A CSV export button.
- The AI review: Claude reads the data through the Supabase connector, following the Weekly Review Protocol.

## Phase 3: nudges (Feb–Mar 2027)

- A web push at 10:00 PM IST if today isn't logged, listing what's still open (Supabase cron, an Edge Function, Web Push). Keep one Apple Reminder as a backup.
- Optionally, fill runs from Strava.

## Maybe: other users (decide no earlier than April 2027)

Only if all three hold: 90 days of personal use, EvalGate shipped, and HexaHang selling beyond friends.

- Starter templates instead of one starter set; onboarding; sign-ups on; pricing; a landing page. Fold the owner's December 2026 layout (`src/lib/habitLayout.ts`) into `seed_starter` with a new migration at that point.
- A paid Supabase plan once other people depend on it.
