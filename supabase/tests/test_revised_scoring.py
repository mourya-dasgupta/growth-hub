"""Behaviour tests for migrations/0002: the bedtime rule kind and the revised score
from 15 Dec 2026. Days are written as the database owner (like the v1 import), since
set_entry only accepts dates up to tomorrow."""

import datetime as dt
from decimal import Decimal

import pytest
from psycopg.types.json import Jsonb

from conftest import A, B
from test_core import bootstrap

FROM = dt.date(2026, 12, 15)
BEFORE = dt.date(2026, 12, 14)

PERFECT_V2_DAY = {
    "sleep_time": "23:10",
    "wake_time": "06:20",
    "morning_sunlight": True,
    "stretching": True,
    "gym": True,
    "hiit": True,
    "quads": True,
    "face_exercises": True,
    "vocal_training": True,
    "protein_goal": True,
    "dairy_free": True,
    "podcast": True,
    "focus_fde_hrs": 2.5,
    "focus_hexahang_hrs": 1.5,
    "biggest_win": "Ran the new scoring",
}


def apply(s, who=A):
    return s.val("owner", "select public.apply_scoring_v2(%s)", (who,))


def score_on(s, day, data, who=A):
    """Score a day as the trigger would, without storing it."""
    row = s.row("owner", "select score, breakdown from public.compute_day_score(%s, %s, %s)", (who, day, Jsonb(data)))
    return float(row[0]), {item["label"]: item["met"] for item in row[1]}


def test_revised_rules_add_up_to_ten_from_the_15th(s):
    bootstrap(s)
    assert apply(s) == 14
    assert apply(s) == 0  # safe to repeat
    in_force = ("select coalesce(sum(points), 0), count(distinct meter_slot), count(*) from public.score_rules "
                "where effective_from <= %s and (effective_to is null or effective_to >= %s)")
    assert s.row(A, in_force, (FROM, FROM)) == (Decimal("10.0"), 10, 14)
    # The day before keeps the starter rules.
    assert s.row(A, in_force, (BEFORE, BEFORE)) == (Decimal("10.0"), 10, 15)


def test_a_perfect_day_under_the_new_rules_scores_ten(s):
    bootstrap(s)
    apply(s)
    score, met = score_on(s, FROM, PERFECT_V2_DAY)
    assert score == 10.0 and all(met.values()), met


def test_the_old_perfect_day_no_longer_scores_ten(s):
    bootstrap(s)
    apply(s)
    old_style = {"wake_time": "07:45", "meditation": True, "deep_breathing": True, "mobility": True,
                 "muscle_focus": ["Knees"], "focus_other_hrs": 3}
    score, met = score_on(s, FROM, old_style)
    assert score == 0.0, met  # wake 07:45 is late; mind, mobility, knees and "other" hours no longer score
    assert score_on(s, BEFORE, old_style)[0] == 4.0  # the 14th still uses the old rules


@pytest.mark.parametrize(
    "bedtime, met",
    [("21:00", True), ("23:00", True), ("23:30", True), ("23:31", False), ("00:30", False), ("02:00", False)],
)
def test_bedtime_counts_midnight_as_late(s, bedtime, met):
    bootstrap(s)
    apply(s)
    assert score_on(s, FROM, {"sleep_time": bedtime})[1]["Asleep by 23:30"] is met


@pytest.mark.parametrize("wake, met", [("05:50", True), ("06:30", True), ("06:31", False), ("08:00", False)])
def test_wake_target_is_six_thirty(s, wake, met):
    bootstrap(s)
    apply(s)
    assert score_on(s, FROM, {"wake_time": wake})[1]["Wake by 6:30"] is met


def test_gym_and_cardio_are_separate_points(s):
    bootstrap(s)
    apply(s)
    assert score_on(s, FROM, {"gym": True})[0] == 1.0
    for key in ("running", "hiit", "football", "terrace_workout"):
        assert score_on(s, FROM, {key: True})[1]["Cardio"] is True, key
    assert score_on(s, FROM, {"gym": True, "running": True, "football": True})[0] == 2.0


def test_core_or_quads_is_one_point_and_knees_no_longer_scores(s):
    bootstrap(s)
    apply(s)
    assert score_on(s, FROM, {"core": True})[0] == 1.0
    assert score_on(s, FROM, {"core": True, "quads": True})[0] == 1.0
    assert score_on(s, FROM, {"muscle_focus": ["Knees"]})[0] == 0.0


def test_deep_work_needs_four_hours_of_fde_and_hexahang(s):
    bootstrap(s)
    apply(s)
    assert score_on(s, FROM, {"focus_fde_hrs": 2, "focus_hexahang_hrs": 2})[1]["Deep work 4h+"] is True
    assert score_on(s, FROM, {"focus_fde_hrs": 3.5})[1]["Deep work 4h+"] is False
    # HH Socials and "other" hours don't count.
    assert score_on(s, FROM, {"focus_fde_hrs": 1, "hh_socials_hrs": 3, "focus_other_hrs": 3})[1]["Deep work 4h+"] is False


def test_days_already_logged_from_the_15th_are_rescored(s):
    bootstrap(s)
    insert = "insert into public.day_logs (user_id, log_date, data) values (%s, %s, %s) returning score"
    assert s.val("owner", insert, (A, dt.date(2026, 12, 16), Jsonb({"meditation": True, "gym": True}))) == Decimal("1.5")
    assert s.val("owner", insert, (A, BEFORE, Jsonb({"meditation": True, "gym": True}))) == Decimal("1.5")
    apply(s)
    get = "select score from public.day_logs where log_date = %s"
    assert s.val(A, get, (dt.date(2026, 12, 16),)) == Decimal("1.0")  # gym 1; meditation no longer scores
    assert s.val(A, get, (BEFORE,)) == Decimal("1.5")  # past days keep the score they earned


def test_each_account_gets_its_own_rules(s):
    bootstrap(s, A)
    bootstrap(s, B)
    apply(s, A)
    assert s.val(B, "select count(*) from public.score_rules where effective_from = %s", (FROM,)) == 0
    assert s.val(A, "select count(*) from public.score_rules where effective_from = %s", (FROM,)) == 14


def test_v1_import_still_scores_old_days_the_v1_way(s):
    bootstrap(s)
    apply(s)
    cutover = dt.date(2026, 12, 8)
    s.rows("owner", "select public.prepare_v1_import(%s, %s)", (A, cutover))
    insert = "insert into public.day_logs (user_id, log_date, data) values (%s, %s, %s) returning score, score_breakdown"
    score, breakdown = s.row("owner", insert, (A, dt.date(2026, 9, 10), Jsonb({"deep_work_hrs": 2, "upskilling_hrs": 1})))
    assert score == Decimal("1.0")
    assert [b["label"] for b in breakdown if b["slot"] == 9] == ["Deep work + upskilling 3h+ (v1)"]
    # 8–14 Dec keep the v2 starter focus rule; from the 15th the new one applies.
    slot9 = ("select label from public.score_rules where meter_slot = 9 and effective_from <= %s "
             "and (effective_to is null or effective_to >= %s)")
    assert [r[0] for r in s.rows(A, slot9, (dt.date(2026, 12, 10), dt.date(2026, 12, 10)))] == ["Focused 3h+"]
    assert [r[0] for r in s.rows(A, slot9, (FROM, FROM))] == ["Deep work 4h+"]


def test_bedtime_rules_need_a_time(s):
    bootstrap(s)
    sql = ("insert into public.score_rules (user_id, meter_slot, label, points, kind, habit_keys) "
           "values (%s, 1, 'Bed', 0.5, 'bedtime_lte', array['sleep_time'])")
    assert s.error("owner", sql, (A,)) == "23514"


def test_clients_cannot_apply_scoring(s):
    bootstrap(s)
    assert s.error(A, "select public.apply_scoring_v2(%s)", (A,)) == "42501"
