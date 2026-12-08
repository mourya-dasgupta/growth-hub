"""Behaviour tests for migrations/0001_core.sql: security, validation, scoring."""

import datetime as dt
from decimal import Decimal

import pytest
from psycopg.types.json import Jsonb

from conftest import A, B

PERFECT_DAY = {
    "wake_time": "07:45",
    "morning_sunlight": True,
    "stretching": True,
    "meditation": True,
    "deep_breathing": True,
    "gym": True,
    "mobility": True,
    "muscle_focus": ["Legs", "Knees"],
    "face_exercises": True,
    "vocal_training": True,
    "protein_goal": True,
    "dairy_free": True,
    "podcast": True,
    "focus_fde_hrs": 2,
    "focus_hexahang_hrs": 1,
    "biggest_win": "Shipped the schema",
}


def bootstrap(s, who=A, tz="Asia/Kolkata"):
    return s.val(who, "select public.bootstrap_user(%s)", (tz,))


def today(s):
    return s.val("owner", "select (now() at time zone 'Asia/Kolkata')::date")


def put(s, day, key, value, who=A):
    """Save like the app does. Returns (score, data); (None, None) when no row exists."""
    row = s.row(
        who,
        "select score, data from public.set_entry(%s, %s, %s)",
        (day, key, None if value is None else Jsonb(value)),
    )
    return (None if row[0] is None else float(row[0])), row[1]


def score(s, day, who=A):
    return float(s.val(who, "select score from public.day_logs where log_date = %s", (day,)))


def breakdown(s, day, who=A):
    items = s.val(who, "select score_breakdown from public.day_logs where log_date = %s", (day,))
    return {item["label"]: item["met"] for item in items}


# --- Setup ------------------------------------------------------------------


def test_bootstrap_seeds_once_and_scores_out_of_ten(s):
    first = bootstrap(s)
    second = bootstrap(s)
    assert first == second == {"timezone": "Asia/Kolkata", "habits": 56, "rules": 15}
    assert s.val(A, "select sum(points) from public.score_rules where effective_to is null") == Decimal("10.0")
    assert s.val(A, "select count(distinct meter_slot) from public.score_rules") == 10


def test_unknown_timezone_falls_back_to_utc(s):
    assert bootstrap(s, who=B, tz="Mars/Olympus_Mons")["timezone"] == "UTC"


# --- Scoring ----------------------------------------------------------------


def test_perfect_day_scores_ten(s):
    bootstrap(s)
    day = today(s)
    for key, value in PERFECT_DAY.items():
        result, _ = put(s, day, key, value)
    assert result == 10.0
    items = s.val(A, "select score_breakdown from public.day_logs where log_date = %s", (day,))
    assert len(items) == 15 and all(item["met"] for item in items)
    assert [item["slot"] for item in items] == sorted(item["slot"] for item in items)
    assert set(items[0]) == {"slot", "label", "points", "met"}


def test_half_points_add_up(s):
    bootstrap(s)
    day = today(s)
    assert put(s, day, "morning_sunlight", True)[0] == 0.5
    assert put(s, day, "stretching", True)[0] == 1.0
    assert put(s, day, "vocal_training", True)[0] == 1.5


@pytest.mark.parametrize("wake, points", [("06:15", 1.0), ("08:00", 1.0), ("08:01", 0.0)])
def test_wake_target_includes_eight_sharp(s, wake, points):
    bootstrap(s)
    assert put(s, today(s), "wake_time", wake)[0] == points


def test_or_groups_award_their_points_once(s):
    bootstrap(s)
    day = today(s)
    put(s, day, "sugar_free", True)
    assert put(s, day, "dairy_free", True)[0] == 0.5
    put(s, day, "football", True)
    assert put(s, day, "running", True)[0] == 1.5


def test_terrace_counts_toward_slot_five_not_trained(s):
    bootstrap(s)
    day = today(s)
    assert put(s, day, "terrace_workout", True)[0] == 0.5
    labels = breakdown(s, day)
    assert labels["Trained"] is False and labels["Terrace or mobility"] is True


def test_knees_half_comes_from_worked_on(s):
    bootstrap(s)
    day = today(s)
    assert put(s, day, "muscle_focus", ["Legs"])[0] == 0.0
    assert put(s, day, "muscle_focus", ["Legs", "Knees"])[0] == 0.5


def test_focused_hours_add_across_tags(s):
    bootstrap(s)
    day = today(s)
    assert put(s, day, "focus_fde_hrs", 1.5)[0] == 0.0
    assert put(s, day, "focus_hexahang_hrs", 1.5)[0] == 1.0
    assert put(s, day, "focus_hexahang_hrs", 1)[0] == 0.0


def test_scoring_ignores_unknown_keys_and_wrong_shapes(s):
    bootstrap(s)
    insert = "insert into public.day_logs (user_id, log_date, data) values (%s, %s, %s) returning score"
    assert s.val("owner", insert, (A, today(s), Jsonb({"mystery": True, "gym": "yes"}))) == Decimal("0.0")


# --- Values -----------------------------------------------------------------


def test_text_is_trimmed_and_blank_clears_it(s):
    bootstrap(s)
    day = today(s)
    result, data = put(s, day, "biggest_win", "  Shipped it  ")
    assert result == 1.0 and data["biggest_win"] == "Shipped it"
    result, data = put(s, day, "biggest_win", "   ")
    assert result == 0.0 and "biggest_win" not in data


def test_false_empty_list_and_null_remove_the_key(s):
    bootstrap(s)
    day = today(s)
    put(s, day, "gym", True)
    put(s, day, "muscle_focus", ["Chest"])
    put(s, day, "steps", 8000)
    assert "gym" not in put(s, day, "gym", False)[1]
    assert "muscle_focus" not in put(s, day, "muscle_focus", [])[1]
    assert put(s, day, "steps", None)[1] == {}


def test_multi_select_is_deduplicated_into_option_order(s):
    bootstrap(s)
    _, data = put(s, today(s), "muscle_focus", ["Knees", "Chest", "Knees"])
    assert data["muscle_focus"] == ["Chest", "Knees"]


@pytest.mark.parametrize(
    "key, value",
    [
        ("not_a_habit", True),
        ("gym", 1),
        ("sleep_quality", 6),
        ("sleep_quality", 2.5),
        ("breakfast", "Huge"),
        ("muscle_focus", ["Neck"]),
        ("muscle_focus", "Knees"),
        ("wake_time", "8:00"),
        ("wake_time", "24:00"),
        ("weight_kg", "78"),
        ("weight_kg", 400),
        ("biggest_win", "x" * 501),
    ],
)
def test_bad_values_are_rejected(s, key, value):
    bootstrap(s)
    assert s.error(A, "select public.set_entry(%s, %s, %s)", (today(s), key, Jsonb(value))) == "22023"


def test_days_can_be_logged_up_to_tomorrow_only(s):
    bootstrap(s)
    day = today(s)
    assert put(s, day + dt.timedelta(days=1), "gym", True)[0] == 1.0
    assert s.error(A, "select public.set_entry(%s, 'gym', 'true')", (day + dt.timedelta(days=2),)) == "22023"


def test_day_type_accepts_known_values_only(s):
    bootstrap(s)
    day = today(s)
    s.rows(A, "select public.set_day_type(%s, 'Weekend')", (day,))
    assert s.val(A, "select day_type from public.day_logs where log_date = %s", (day,)) == "Weekend"
    assert s.error(A, "select public.set_day_type(%s, 'Holiday')", (day,)) == "23514"


def test_clearing_a_value_on_an_untouched_day_creates_no_row(s):
    bootstrap(s)
    assert put(s, today(s), "gym", None) == (None, None)
    assert s.val(A, "select count(*) from public.day_logs") == 0


def test_renaming_a_habit_keeps_its_data_and_score(s):
    bootstrap(s)
    day = today(s)
    put(s, day, "wake_time", "07:10")
    s.rows(A, "update public.habits set label = 'Up at' where key = 'wake_time'")
    assert s.val(A, "select data ->> 'wake_time' from public.day_logs where log_date = %s", (day,)) == "07:10"
    assert score(s, day) == 1.0


def test_new_habits_are_saved_but_unscored(s):
    bootstrap(s)
    s.rows(A, "insert into public.habits (key, label, section, input_type) "
              "values ('cold_shower', 'Cold shower', 'Morning', 'check')")
    result, data = put(s, today(s), "cold_shower", True)
    assert data == {"cold_shower": True} and result == 0.0


def test_rating_habits_need_a_range(s):
    bootstrap(s)
    sql = ("insert into public.habits (key, label, section, input_type) "
           "values ('joy', 'Joy', 'Evening', 'rating')")
    assert s.error(A, sql) == "23514"


def test_day_entries_view_flattens_a_day(s):
    bootstrap(s)
    day = today(s)
    put(s, day, "gym", True)
    put(s, day, "weight_kg", 78.4)
    put(s, day, "lunch", "Normal")
    rows = s.rows(A, "select key, value from public.day_entries where log_date = %s order by key", (day,))
    assert rows == [("gym", True), ("lunch", "Normal"), ("weight_kg", 78.4)]


# --- Security ---------------------------------------------------------------


def test_users_only_ever_see_their_own_rows(s):
    bootstrap(s, A)
    bootstrap(s, B)
    put(s, today(s), "gym", True, who=A)
    s.rows(A, "insert into public.habits (key, label, section, input_type) "
              "values ('cold_shower', 'Cold shower', 'Morning', 'check')")
    assert s.val(B, "select count(*) from public.day_logs") == 0
    assert s.val(B, "select count(*) from public.day_entries") == 0
    assert s.val(B, "select count(*) from public.habits where key = 'cold_shower'") == 0
    assert s.val(B, "select count(*) from public.habits") == 56
    assert s.val(B, "select count(*) from public.profiles") == 1
    assert s.val(A, "select count(*) from public.day_logs") == 1


@pytest.mark.parametrize(
    "sql",
    [
        "select * from public.day_logs",
        "select * from public.habits",
        "select * from public.score_rules",
        "select * from public.day_entries",
        "select * from public.profiles",
        "select public.bootstrap_user('UTC')",
        "select public.set_entry(current_date, 'gym', 'true')",
        "select public.set_day_type(current_date, 'WFH')",
        "select public.recompute_scores(current_date, current_date)",
    ],
)
def test_signed_out_requests_get_nothing(s, sql):
    assert s.error("anon", sql) == "42501"


@pytest.mark.parametrize(
    "sql",
    [
        "insert into public.day_logs (user_id, log_date, data) values (auth.uid(), current_date, '{}')",
        "update public.day_logs set score = 10",
        "delete from public.day_logs",
        "update public.score_rules set points = 5",
        "insert into public.score_rules (user_id, meter_slot, label, points, kind, habit_keys) "
        "values (auth.uid(), 1, 'x', 1, 'any_true', array['gym'])",
        "delete from public.score_rules",
        "delete from public.habits",
        "update public.habits set key = 'renamed'",
        "update public.habits set input_type = 'text'",
        f"insert into public.habits (user_id, key, label, section, input_type) "
        f"values ('{B}', 'sneaky', 'Sneaky', 'Morning', 'check')",
        "update public.profiles set user_id = auth.uid()",
        "insert into public.profiles (user_id) values (auth.uid())",
    ],
)
def test_clients_cannot_write_around_the_api(s, sql):
    bootstrap(s)
    assert s.error(A, sql) == "42501"


@pytest.mark.parametrize(
    "sql",
    [
        f"select * from public.compute_day_score('{A}', current_date, '{{}}')",
        f"select public.seed_starter('{A}')",
        f"select public.prepare_v1_import('{A}')",
        f"select public.assert_loggable_date('{A}', current_date)",
    ],
)
def test_internal_functions_are_not_exposed(s, sql):
    bootstrap(s)
    assert s.error(A, sql) == "42501"


# --- Changing the rules ------------------------------------------------------


def test_revising_a_rule_never_rewrites_past_days(s):
    bootstrap(s)
    day = today(s)
    yesterday = day - dt.timedelta(days=1)
    put(s, yesterday, "wake_time", "07:50")
    put(s, day, "wake_time", "07:50")
    rule_id = s.val(A, "select id from public.score_rules where label = 'Wake by 8:00'")
    s.rows(A, "select public.revise_rule(%s, %s, %s)",
           (rule_id, Jsonb({"at_or_before": "07:30", "label": "Wake by 7:30"}), day))
    assert score(s, yesterday) == 1.0          # history keeps the 8:00 rule
    assert score(s, day) == 0.0                # today moved to the 7:30 rule at once
    assert put(s, yesterday, "stretching", True)[0] == 1.5   # editing the past still uses the past rule
    assert s.val(A, "select count(*) from public.score_rules where meter_slot = 1") == 2


def test_rule_revisions_move_forward_and_stay_private(s):
    bootstrap(s, A)
    bootstrap(s, B)
    day = today(s)
    rule_id = s.val(A, "select id from public.score_rules where label = 'Wake by 8:00'")
    revise = "select public.revise_rule(%s, %s, %s)"
    assert s.error(A, revise, (rule_id, Jsonb({"label": "x"}), dt.date(2000, 1, 1))) == "22023"
    assert s.error(A, revise, (rule_id, Jsonb({"colour": "red"}), day)) == "22023"
    assert s.error(B, revise, (rule_id, Jsonb({"label": "x"}), day)) == "P0002"


def test_recompute_touches_only_the_callers_days(s):
    bootstrap(s, A)
    bootstrap(s, B)
    day = today(s)
    put(s, day, "gym", True)
    put(s, day - dt.timedelta(days=1), "gym", True)
    window = (day - dt.timedelta(days=7), day)
    assert s.val(A, "select public.recompute_scores(%s, %s)", window) == 2
    assert s.val(B, "select public.recompute_scores(%s, %s)", window) == 0


# --- v1 history ---------------------------------------------------------------


def test_v1_history_keeps_v1_scoring(s):
    cutover = dt.date(2026, 12, 8)
    s.rows("owner", "select public.prepare_v1_import(%s, %s)", (A, cutover))
    s.rows("owner", "select public.prepare_v1_import(%s, %s)", (A, cutover))  # safe to repeat
    insert = ("insert into public.day_logs (user_id, log_date, day_type, data) "
              "values (%s, %s, 'WFH', %s) returning score")
    # v1 counted Deep work + Upskilling, never Business hours
    assert s.val("owner", insert, (A, dt.date(2026, 9, 10),
                 Jsonb({"deep_work_hrs": 2, "upskilling_hrs": 1, "business_hrs": 3}))) == Decimal("1.0")
    assert s.val("owner", insert, (A, dt.date(2026, 9, 11),
                 Jsonb({"deep_work_hrs": 2, "business_hrs": 2}))) == Decimal("0.0")
    # the new focused-hours keys only count from the cutover
    assert s.val("owner", insert, (A, dt.date(2026, 9, 12), Jsonb({"focus_fde_hrs": 3}))) == Decimal("0.0")
    bootstrap(s, A)
    assert put(s, today(s), "focus_hexahang_hrs", 3)[0] == 1.0
    assert s.val(A, "select count(*) from public.score_rules where meter_slot = 9") == 2
    assert s.val(A, "select bool_and(archived) from public.habits "
                    "where key in ('deep_work_hrs', 'upskilling_hrs', 'business_hrs')") is True
