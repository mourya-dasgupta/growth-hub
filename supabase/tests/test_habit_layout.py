"""The app's one-time habit tidy (src/lib/habitLayout.ts) uses only edits a signed-in
user is granted, and moving, renaming or archiving habits never changes a score."""

from conftest import A
from test_core import bootstrap, put, today


def test_layout_edits_are_allowed_and_keep_scores(s):
    bootstrap(s)
    day = today(s)
    put(s, day, "face_exercises", True)
    put(s, day, "vocal_training", True)
    put(s, day, "terrace_workout", True)
    put(s, day, "vitamins", True)
    before = float(s.val(A, "select score from public.day_logs where log_date = %s", (day,)))
    assert before == 1.5  # face + vocal (slot 6) and terrace (slot 5)

    # The same kinds of edit the app makes, as the signed-in owner.
    s.rows(A, "update public.habits set label = 'Sunlight' where key = 'morning_sunlight'")
    s.rows(A, "update public.habits set section = 'Training', sort_order = 241 where key = 'face_exercises'")
    s.rows(A, "update public.habits set section = 'Nutrition' where section = 'Food'")
    s.rows(A, "update public.habits set unit = 'hrs' where key = 'focus_fde_hrs'")
    s.rows(A, "update public.habits set show_when = array_append(show_when, 'hiit') where key = 'muscle_focus'")
    s.rows(A, "update public.habits set archived = true where key in ('vitamins', 'mobility')")
    s.rows(A, "update public.habits set archived = true, placement = 'daily' where placement = 'more'")
    s.rows(A, "insert into public.habits (key, label, section, input_type, unit, step, min_value, max_value, "
              "placement, sort_order, polarity) values ('hh_socials_hrs', 'HH Socials', 'Productivity', "
              "'stepper', 'hrs', 0.5, 0, 16, 'daily', 515, 'good')")
    s.rows(A, "insert into public.habits (key, label, section, input_type, placement, sort_order, polarity) "
              "values ('hiit', 'HIIT', 'Training', 'check', 'daily', 235, 'good')")

    assert s.val(A, "select count(*) from public.habits where placement = 'more'") == 0
    assert s.val(A, "select count(*) from public.habits where archived") == 10

    # The second step: archive three, bring two back.
    s.rows(A, "update public.habits set archived = true where key in ('nap', 'workout_min', 'focus_other_hrs')")
    s.rows(A, "update public.habits set archived = false, sort_order = 625 where key = 'productivity_rating'")
    s.rows(A, "update public.habits set archived = false, sort_order = 407 where key = 'post_meal_walk'")
    assert s.val(A, "select count(*) from public.habits where archived") == 11
    assert s.val(A, "select archived from public.habits where key = 'productivity_rating'") is False
    # Archived values stay in the day; new habits save but don't score.
    result, data = put(s, day, "hiit", True)
    assert data["vitamins"] is True and data["hiit"] is True
    assert result == before
    assert float(s.val(A, "select score from public.day_logs where log_date = %s", (day,))) == before
