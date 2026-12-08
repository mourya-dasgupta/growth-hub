"""Builds made-up fixture data for screenshots, scored by the real migration.

Needs a disposable Postgres (the same DATABASE_URL as the SQL tests). Creates and
drops a database called growth_hub_fixtures. Never point it at the real project.

    DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres python scripts/make-fixtures.py
"""

import datetime as dt
import json
import os
import pathlib

import psycopg
from psycopg import conninfo
from psycopg.types.json import Jsonb

ROOT = pathlib.Path(__file__).resolve().parents[1]
DB = "growth_hub_fixtures"
USER = "00000000-0000-4000-8000-0000000000f1"
TODAY = dt.date(2026, 12, 8)

# Made-up days: (days before TODAY, day type, entries)
DAYS = [
    (0, "WFH", {"sleep_time": "23:35", "wake_time": "06:45", "sleep_quality": 4, "weight_kg": 78.4,
                "morning_sunlight": True, "meditation": True, "gym": True, "muscle_focus": ["Legs", "Knees"],
                "workout_min": 60, "breakfast": "Normal", "protein_goal": True, "focus_fde_hrs": 2.5}),
    (1, "WFH", {"sleep_time": "23:50", "wake_time": "07:05", "morning_sunlight": True, "stretching": True,
                "meditation": True, "deep_breathing": True, "running": True, "distance_km": 5.2,
                "protein_goal": True, "sugar_free": True, "podcast": True, "focus_fde_hrs": 3,
                "focus_hexahang_hrs": 1, "biggest_win": "Shipped the onboarding draft", "mood": 4}),
    (2, "Weekend", {"wake_time": "08:20", "stretching": True, "junk_food": True, "mood": 3}),
    (3, "Weekend", {"wake_time": "07:40", "gym": True, "face_exercises": True, "vocal_training": True,
                    "biggest_win": "Long walk", "focus_other_hrs": 1}),
    (5, "Field Day", {"wake_time": "06:30", "football": True, "book_reading": True, "biggest_win": "Site visit went well"}),
    (6, "WFH", {"wake_time": "06:55", "morning_sunlight": True, "stretching": True, "terrace_workout": True,
                "focus_fde_hrs": 4, "book_reading": True, "biggest_win": "Fixed the flaky build"}),
    (7, "WFH", {"wake_time": "07:10", "meditation": True, "focus_fde_hrs": 2}),
]


def main():
    admin = os.environ["DATABASE_URL"]
    with psycopg.connect(admin, autocommit=True) as c:
        c.execute(f"drop database if exists {DB} with (force)")
        c.execute(f"create database {DB}")
    dsn = conninfo.make_conninfo(admin, dbname=DB)
    out = {}
    with psycopg.connect(dsn, autocommit=True) as c:
        c.execute((ROOT / "supabase/tests/supabase_shim.sql").read_text())
        for m in sorted((ROOT / "supabase/migrations").glob("*.sql")):
            c.execute(m.read_text())
        c.execute("insert into auth.users (id, email) values (%s, 'owner@example.test')", (USER,))
        c.execute("select set_config('request.jwt.claims', %s, false)", (json.dumps({"sub": USER, "role": "authenticated"}),))
        c.execute("select public.bootstrap_user('Asia/Kolkata')")
        for back, day_type, entries in DAYS:
            day = TODAY - dt.timedelta(days=back)
            # assert_loggable_date compares with the server's today; fixtures are fixed in Dec 2026.
            c.execute("insert into public.day_logs (user_id, log_date, day_type) values (%s, %s, %s)", (USER, day, day_type))
            for k, v in entries.items():
                c.execute("update public.day_logs set data = data || jsonb_build_object(%s::text, %s::jsonb) "
                          "where user_id = %s and log_date = %s", (k, Jsonb(v), USER, day))
        out["habits"] = c.execute(
            "select coalesce(jsonb_agg(to_jsonb(h) - 'user_id' - 'created_at' order by sort_order), '[]') from public.habits h").fetchone()[0]
        out["rules"] = c.execute(
            "select coalesce(jsonb_agg(to_jsonb(r) - 'user_id' - 'created_at' order by meter_slot, label), '[]') from public.score_rules r").fetchone()[0]
        out["days"] = c.execute(
            "select coalesce(jsonb_agg(jsonb_build_object('log_date', log_date, 'day_type', day_type, 'data', data, "
            "'score', score, 'score_breakdown', score_breakdown, 'updated_at', updated_at) order by log_date desc), '[]') "
            "from public.day_logs").fetchone()[0]
    with psycopg.connect(admin, autocommit=True) as c:
        c.execute(f"drop database if exists {DB} with (force)")
    path = ROOT / "scripts/fixtures/screenshot-data.json"
    path.write_text(json.dumps(out, indent=1, default=str) + "\n")
    print(f"wrote {path}: {len(out['habits'])} habits, {len(out['rules'])} rules, {len(out['days'])} days")


if __name__ == "__main__":
    main()
