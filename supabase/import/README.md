# Importing the v1 (Notion) history

v1 lived in Notion: 81 logged days, July to October 2026. Claude runs the import once, with the owner; CI never does. Its data never enters this repository: `supabase/import/*.sql` is ignored by git.

1. Run `select public.prepare_v1_import('<owner user id>', date '2026-12-08');` as the database owner. It adds v1's Deep work, Upskilling and Business hours as archived habits, and dates the focus rule so that v1 days score as they did in v1.
2. Insert the exported days into `day_logs` as the database owner. The trigger scores each one.
3. Check the number of imported rows, and that no row uses a key missing from `habits`.

## Field mapping

| v1 (Notion) | v2 key |
|---|---|
| Date | `log_date` |
| Day Type | `day_type` |
| Sleep Time, Wake Time (UTC timestamps) | `sleep_time`, `wake_time` as `"HH:MM"` in IST |
| Sleep Quality, Mood, Energy, Stress, Focus, Productivity (`"1"`–`"5"`) | `sleep_quality`, `mood`, `energy`, `stress`, `focus_rating`, `productivity_rating` as numbers |
| Weight (kg), Water (L), Steps, Social Media (min) | `weight_kg`, `water_l`, `steps`, `social_min` |
| Workout Duration (min), Distance (km), Muscle Focus | `workout_min`, `distance_km`, `muscle_focus` |
| Breakfast, Lunch, Dinner and their notes | `breakfast`, `lunch`, `dinner`, `breakfast_note`, `lunch_note`, `dinner_note` |
| Deep Work (hrs), Upskilling (hrs), Business (hrs) | `deep_work_hrs`, `upskilling_hrs`, `business_hrs` (archived) |
| Biggest Win, Biggest Challenge | `biggest_win`, `biggest_challenge` |
| Every checkbox | the same name in snake_case (Post-Meal Walk → `post_meal_walk`), stored only when ticked |
