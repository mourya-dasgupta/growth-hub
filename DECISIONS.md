# Decisions

Newest first. Each entry says what was decided, why, and how to undo it. Dates and times are IST.

**Needs applying:** nothing. (`0001_core.sql` is applied during setup.)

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
