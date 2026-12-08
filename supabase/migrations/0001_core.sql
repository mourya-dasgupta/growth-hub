-- Growth Hub v2 · migration 0001_core
--
-- Creates the whole Phase 1 data layer:
--   tables    profiles, habits, score_rules, day_logs, plus the day_entries view
--   security  row level security everywhere; clients read only their own rows and
--             write day data only through set_entry / set_day_type
--   scoring   computed in Postgres by a trigger, from dated rules, so changing a
--             rule never rewrites the score an old day earned
--   admin     revise_rule, recompute_scores, prepare_v1_import (Notion history)
--
-- Apply once: Supabase dashboard -> SQL editor -> paste -> Run, or through the
-- Supabase connector. Re-running is safe. Never edit this file after it has been
-- applied to the live project; add 0002_<what>.sql instead.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  timezone   text not null default 'UTC',
  created_at timestamptz not null default now()
);

create table if not exists public.habits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key         text not null,          -- permanent id used in day_logs.data and rules
  label       text not null,          -- free to rename at any time
  section     text not null,
  input_type  text not null,
  options     text[],                 -- select / multi only
  unit        text,
  step        numeric,
  min_value   numeric,
  max_value   numeric,
  show_when   text[],                 -- show only once any of these keys is filled
  polarity    text not null default 'good',
  placement   text not null default 'daily',
  sort_order  integer not null default 0,
  archived    boolean not null default false,
  created_at  timestamptz not null default now(),
  constraint habits_user_key unique (user_id, key),
  constraint habits_key_format check (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  constraint habits_label_length check (char_length(btrim(label)) between 1 and 60),
  constraint habits_section_length check (char_length(btrim(section)) between 1 and 40),
  constraint habits_input_type check (
    input_type in ('check', 'number', 'stepper', 'rating', 'select', 'multi', 'text', 'time')),
  constraint habits_options check (
    (input_type in ('select', 'multi')) = (coalesce(cardinality(options), 0) > 0)),
  constraint habits_rating_range check (
    input_type <> 'rating' or (min_value is not null and max_value is not null)),
  constraint habits_range check (min_value is null or max_value is null or min_value <= max_value),
  constraint habits_polarity check (polarity in ('good', 'bad', 'neutral')),
  constraint habits_placement check (placement in ('daily', 'more'))
);

create table if not exists public.score_rules (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  meter_slot     smallint not null,     -- which of the meter's segments this rule fills
  label          text not null,
  points         numeric(3,1) not null,
  kind           text not null,
  habit_keys     text[] not null,
  threshold      numeric,               -- sum_gte
  at_or_before   time,                  -- time_lte
  option_value   text,                  -- option_selected
  effective_from date not null default date '2000-01-01',
  effective_to   date,                  -- null = still in force
  created_at     timestamptz not null default now(),
  constraint score_rules_slot check (meter_slot between 1 and 20),
  constraint score_rules_points check (points > 0 and points <= 10),
  constraint score_rules_kind check (
    kind in ('any_true', 'sum_gte', 'time_lte', 'text_present', 'option_selected')),
  constraint score_rules_keys check (cardinality(habit_keys) between 1 and 10),
  constraint score_rules_params check (
        (kind = 'sum_gte')         = (threshold is not null)
    and (kind = 'time_lte')        = (at_or_before is not null)
    and (kind = 'option_selected') = (option_value is not null)),
  constraint score_rules_window check (effective_to is null or effective_to >= effective_from)
);

create index if not exists score_rules_user_window_idx
  on public.score_rules (user_id, effective_from);

create table if not exists public.day_logs (
  user_id         uuid not null references auth.users (id) on delete cascade,
  log_date        date not null,
  day_type        text,
  data            jsonb not null default '{}'::jsonb,   -- { habit_key: value }
  score           numeric(4,1) not null default 0,      -- written by trigger only
  score_breakdown jsonb not null default '[]'::jsonb,   -- written by trigger only
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (user_id, log_date),
  constraint day_logs_day_type check (
    day_type is null or day_type in ('WFH', 'Weekend', 'Field Day', 'Sick', 'Vacation')),
  constraint day_logs_data_object check (jsonb_typeof(data) = 'object')
);

-- One row per filled value; handy for SQL reviews. Runs with the caller's
-- rights, so row level security on day_logs still applies.
create or replace view public.day_entries
with (security_invoker = true)
as
select d.user_id, d.log_date, d.day_type, d.score, e.key, e.value
from public.day_logs d
cross join lateral jsonb_each(d.data) as e(key, value);

-- ---------------------------------------------------------------------------
-- Scoring
-- ---------------------------------------------------------------------------

-- Score one day against the rules in force on that date.
create or replace function public.compute_day_score(p_user uuid, p_date date, p_data jsonb)
returns table (score numeric, breakdown jsonb)
language sql
stable
set search_path = ''
as $$
  with active_rules as (
    select r.*
    from public.score_rules r
    where r.user_id = p_user
      and r.effective_from <= p_date
      and (r.effective_to is null or r.effective_to >= p_date)
  ),
  judged as (
    select
      r.meter_slot,
      r.label,
      r.points,
      case r.kind
        when 'any_true' then exists (
          select 1 from unnest(r.habit_keys) as u(k)
          where p_data -> u.k = 'true'::jsonb)
        when 'sum_gte' then coalesce((
          select sum((p_data ->> u.k)::numeric)
          from unnest(r.habit_keys) as u(k)
          where jsonb_typeof(p_data -> u.k) = 'number'), 0) >= r.threshold
        when 'time_lte' then coalesce((
          select bool_or((p_data ->> u.k)::time <= r.at_or_before)
          from unnest(r.habit_keys) as u(k)
          where jsonb_typeof(p_data -> u.k) = 'string'
            and (p_data ->> u.k) ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'), false)
        when 'text_present' then exists (
          select 1 from unnest(r.habit_keys) as u(k)
          where jsonb_typeof(p_data -> u.k) = 'string'
            and btrim(p_data ->> u.k) <> '')
        when 'option_selected' then exists (
          select 1 from unnest(r.habit_keys) as u(k)
          where (jsonb_typeof(p_data -> u.k) = 'array' and (p_data -> u.k) ? r.option_value)
             or (jsonb_typeof(p_data -> u.k) = 'string' and p_data ->> u.k = r.option_value))
        else false
      end as met
    from active_rules r
  )
  select
    coalesce(sum(j.points) filter (where j.met), 0)::numeric(4,1),
    coalesce(jsonb_agg(jsonb_build_object(
        'slot', j.meter_slot, 'label', j.label, 'points', j.points, 'met', j.met)
      order by j.meter_slot, j.label), '[]'::jsonb)
  from judged j;
$$;

create or replace function public.day_logs_apply_score()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_score     numeric;
  v_breakdown jsonb;
begin
  select s.score, s.breakdown into v_score, v_breakdown
  from public.compute_day_score(new.user_id, new.log_date, new.data) as s;
  new.score := coalesce(v_score, 0);
  new.score_breakdown := coalesce(v_breakdown, '[]'::jsonb);
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists day_logs_apply_score on public.day_logs;
create trigger day_logs_apply_score
  before insert or update on public.day_logs
  for each row execute function public.day_logs_apply_score();

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by clients)
-- ---------------------------------------------------------------------------

create or replace function public.assert_loggable_date(p_user uuid, p_date date)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_tz    text;
  v_today date;
begin
  select p.timezone into v_tz from public.profiles p where p.user_id = p_user;
  v_today := (now() at time zone coalesce(v_tz, 'UTC'))::date;
  if p_date is null or p_date < date '2000-01-01' or p_date > v_today + 1 then
    raise exception 'You can log any day up to tomorrow (%), not %.', v_today + 1, p_date
      using errcode = '22023';
  end if;
end;
$$;

-- The starter template: habits and the 10-point score. Runs once per user.
create or replace function public.seed_starter(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_training text[] := array[
    'gym', 'running', 'football', 'terrace_workout', 'mobility', 'indoor_sport', 'energise_drill'];
  v_meals text[] := array['Skipped', 'Light', 'Normal', 'Heavy'];
begin
  if not exists (select 1 from public.habits h where h.user_id = p_user) then
    insert into public.habits
      (user_id, key, label, section, input_type, options, unit, step, min_value, max_value,
       show_when, polarity, placement, sort_order)
    values
      -- Morning
      (p_user, 'sleep_time',          'Slept at',          'Morning',         'time',    null, null,    null, null, null,   null,                'neutral', 'daily', 100),
      (p_user, 'wake_time',           'Woke at',           'Morning',         'time',    null, null,    null, null, null,   null,                'neutral', 'daily', 110),
      (p_user, 'sleep_quality',       'Sleep quality',     'Morning',         'rating',  null, null,    1,    1,    5,      null,                'good',    'daily', 120),
      (p_user, 'weight_kg',           'Weight',            'Morning',         'number',  null, 'kg',    0.1,  30,   250,    null,                'neutral', 'daily', 130),
      (p_user, 'morning_sunlight',    'Morning sunlight',  'Morning',         'check',   null, null,    null, null, null,   null,                'good',    'daily', 140),
      (p_user, 'stretching',          'Stretching',        'Morning',         'check',   null, null,    null, null, null,   null,                'good',    'daily', 150),
      (p_user, 'meditation',          'Meditation',        'Morning',         'check',   null, null,    null, null, null,   null,                'good',    'daily', 160),
      (p_user, 'deep_breathing',      'Deep breathing',    'Morning',         'check',   null, null,    null, null, null,   null,                'good',    'daily', 170),
      (p_user, 'vitamins',            'Vitamins',          'Morning',         'check',   null, null,    null, null, null,   null,                'good',    'daily', 180),
      -- Training
      (p_user, 'gym',                 'Gym',               'Training',        'check',   null, null,    null, null, null,   null,                'good',    'daily', 200),
      (p_user, 'running',             'Running',           'Training',        'check',   null, null,    null, null, null,   null,                'good',    'daily', 210),
      (p_user, 'football',            'Football',          'Training',        'check',   null, null,    null, null, null,   null,                'good',    'daily', 220),
      (p_user, 'terrace_workout',     'Terrace workout',   'Training',        'check',   null, null,    null, null, null,   null,                'good',    'daily', 230),
      (p_user, 'mobility',            'Mobility',          'Training',        'check',   null, null,    null, null, null,   null,                'good',    'daily', 240),
      (p_user, 'muscle_focus',        'Worked on',         'Training',        'multi',
         array['Chest', 'Back', 'Shoulders', 'Arms', 'Biceps', 'Triceps', 'Legs', 'Abs', 'Core', 'Cardio', 'Rope', 'Full Body', 'Knees'],
                                                                                           null,    null, null, null,   v_training,          'neutral', 'daily', 250),
      (p_user, 'workout_min',         'Workout',           'Training',        'stepper', null, 'min',   15,   0,    600,    v_training,          'good',    'daily', 260),
      (p_user, 'distance_km',         'Distance',          'Training',        'number',  null, 'km',    0.1,  0,    100,    array['running'],    'good',    'daily', 270),
      (p_user, 'indoor_sport',        'Indoor sport',      'Training',        'check',   null, null,    null, null, null,   null,                'good',    'more',  280),
      (p_user, 'energise_drill',      'Energise drill',    'Training',        'check',   null, null,    null, null, null,   null,                'good',    'more',  290),
      -- Practice
      (p_user, 'face_exercises',      'Face exercises',    'Practice',        'check',   null, null,    null, null, null,   null,                'good',    'daily', 300),
      (p_user, 'vocal_training',      'Vocal training',    'Practice',        'check',   null, null,    null, null, null,   null,                'good',    'daily', 310),
      (p_user, 'music',               'Music',             'Practice',        'check',   null, null,    null, null, null,   null,                'good',    'more',  320),
      -- Food
      (p_user, 'breakfast',           'Breakfast',         'Food',            'select',  v_meals, null, null, null, null,   null,                'neutral', 'daily', 400),
      (p_user, 'breakfast_note',      'Breakfast note',    'Food',            'text',    null, null,    null, null, null,   array['breakfast'],  'neutral', 'daily', 405),
      (p_user, 'lunch',               'Lunch',             'Food',            'select',  v_meals, null, null, null, null,   null,                'neutral', 'daily', 410),
      (p_user, 'lunch_note',          'Lunch note',        'Food',            'text',    null, null,    null, null, null,   array['lunch'],      'neutral', 'daily', 415),
      (p_user, 'dinner',              'Dinner',            'Food',            'select',  v_meals, null, null, null, null,   null,                'neutral', 'daily', 420),
      (p_user, 'dinner_note',         'Dinner note',       'Food',            'text',    null, null,    null, null, null,   array['dinner'],     'neutral', 'daily', 425),
      (p_user, 'protein_goal',        'Protein goal',      'Food',            'check',   null, null,    null, null, null,   null,                'good',    'daily', 430),
      (p_user, 'sugar_free',          'Sugar free',        'Food',            'check',   null, null,    null, null, null,   null,                'good',    'daily', 440),
      (p_user, 'dairy_free',          'Dairy free',        'Food',            'check',   null, null,    null, null, null,   null,                'good',    'daily', 450),
      (p_user, 'veg_day',             'Veg day',           'Food',            'check',   null, null,    null, null, null,   null,                'neutral', 'daily', 460),
      (p_user, 'caffeine',            'Caffeine',          'Food',            'check',   null, null,    null, null, null,   null,                'neutral', 'daily', 470),
      (p_user, 'junk_food',           'Junk food',         'Food',            'check',   null, null,    null, null, null,   null,                'bad',     'daily', 480),
      (p_user, 'alcohol',             'Alcohol',           'Food',            'check',   null, null,    null, null, null,   null,                'bad',     'daily', 490),
      (p_user, 'water_l',             'Water',             'Food',            'stepper', null, 'L',     0.25, 0,    10,     null,                'good',    'daily', 495),
      (p_user, 'post_meal_walk',      'Post-meal walk',    'Food',            'check',   null, null,    null, null, null,   null,                'good',    'more',  498),
      -- Work & learning
      (p_user, 'focus_fde_hrs',       'Focused · FDE',     'Work & learning', 'stepper', null, 'h',     0.5,  0,    16,     null,                'good',    'daily', 500),
      (p_user, 'focus_hexahang_hrs',  'Focused · HexaHang','Work & learning', 'stepper', null, 'h',     0.5,  0,    16,     null,                'good',    'daily', 510),
      (p_user, 'focus_other_hrs',     'Focused · other',   'Work & learning', 'stepper', null, 'h',     0.5,  0,    16,     null,                'good',    'daily', 520),
      (p_user, 'coding',              'Coding',            'Work & learning', 'check',   null, null,    null, null, null,   null,                'good',    'daily', 530),
      (p_user, 'book_reading',        'Book reading',      'Work & learning', 'check',   null, null,    null, null, null,   null,                'good',    'daily', 540),
      (p_user, 'podcast',             'Podcast',           'Work & learning', 'check',   null, null,    null, null, null,   null,                'good',    'daily', 550),
      (p_user, 'personal_post',       'Personal post',     'Work & learning', 'check',   null, null,    null, null, null,   null,                'good',    'daily', 560),
      (p_user, 'business_post',       'Business post',     'Work & learning', 'check',   null, null,    null, null, null,   null,                'good',    'daily', 570),
      (p_user, 'social_min',          'Social media',      'Work & learning', 'number',  null, 'min',   1,    0,    1440,   null,                'bad',     'daily', 580),
      (p_user, 'startup_stories',     'Startup stories',   'Work & learning', 'check',   null, null,    null, null, null,   null,                'good',    'more',  590),
      -- Evening
      (p_user, 'mood',                'Mood',              'Evening',         'rating',  null, null,    1,    1,    5,      null,                'good',    'daily', 600),
      (p_user, 'energy',              'Energy',            'Evening',         'rating',  null, null,    1,    1,    5,      null,                'good',    'daily', 610),
      (p_user, 'stress',              'Stress',            'Evening',         'rating',  null, null,    1,    1,    5,      null,                'bad',     'daily', 620),
      (p_user, 'steps',               'Steps',             'Evening',         'number',  null, 'steps', 1,    0,    100000, null,                'good',    'daily', 630),
      (p_user, 'nap',                 'Nap',               'Evening',         'check',   null, null,    null, null, null,   null,                'neutral', 'daily', 640),
      (p_user, 'biggest_win',         'Biggest win',       'Evening',         'text',    null, null,    null, null, null,   null,                'good',    'daily', 650),
      (p_user, 'focus_rating',        'Focus',             'Evening',         'rating',  null, null,    1,    1,    5,      null,                'good',    'more',  660),
      (p_user, 'productivity_rating', 'Productivity',      'Evening',         'rating',  null, null,    1,    1,    5,      null,                'good',    'more',  670),
      (p_user, 'biggest_challenge',   'Biggest challenge', 'Evening',         'text',    null, null,    null, null, null,   null,                'neutral', 'more',  680);
  end if;

  if not exists (select 1 from public.score_rules r where r.user_id = p_user) then
    insert into public.score_rules
      (user_id, meter_slot, label, points, kind, habit_keys, threshold, at_or_before, option_value)
    values
      (p_user, 1,  'Wake by 8:00',        1.0, 'time_lte',        array['wake_time'],                                            null, time '08:00', null),
      (p_user, 2,  'Morning sunlight',    0.5, 'any_true',        array['morning_sunlight'],                                     null, null,         null),
      (p_user, 2,  'Stretching',          0.5, 'any_true',        array['stretching'],                                           null, null,         null),
      (p_user, 3,  'Meditation',          0.5, 'any_true',        array['meditation'],                                           null, null,         null),
      (p_user, 3,  'Deep breathing',      0.5, 'any_true',        array['deep_breathing'],                                       null, null,         null),
      (p_user, 4,  'Trained',             1.0, 'any_true',        array['gym', 'running', 'football'],                           null, null,         null),
      (p_user, 5,  'Terrace or mobility', 0.5, 'any_true',        array['terrace_workout', 'mobility'],                          null, null,         null),
      (p_user, 5,  'Knees',               0.5, 'option_selected', array['muscle_focus'],                                         null, null,         'Knees'),
      (p_user, 6,  'Face exercises',      0.5, 'any_true',        array['face_exercises'],                                       null, null,         null),
      (p_user, 6,  'Vocal training',      0.5, 'any_true',        array['vocal_training'],                                       null, null,         null),
      (p_user, 7,  'Protein goal',        0.5, 'any_true',        array['protein_goal'],                                         null, null,         null),
      (p_user, 7,  'Sugar or dairy free', 0.5, 'any_true',        array['sugar_free', 'dairy_free'],                             null, null,         null),
      (p_user, 8,  'Book or podcast',     1.0, 'any_true',        array['book_reading', 'podcast'],                              null, null,         null),
      (p_user, 9,  'Focused 3h+',         1.0, 'sum_gte',         array['focus_fde_hrs', 'focus_hexahang_hrs', 'focus_other_hrs'], 3,  null,         null),
      (p_user, 10, 'Biggest win',         1.0, 'text_present',    array['biggest_win'],                                          null, null,         null);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Client API (signed-in users)
-- ---------------------------------------------------------------------------

-- Call once after every sign-in. Creates the profile and the starter template
-- the first time; afterwards it only reports what exists.
create or replace function public.bootstrap_user(p_timezone text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tz  text;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  select z.name into v_tz from pg_catalog.pg_timezone_names z where z.name = p_timezone;
  insert into public.profiles (user_id, timezone)
  values (v_uid, coalesce(v_tz, 'UTC'))
  on conflict (user_id) do nothing;
  perform public.seed_starter(v_uid);
  return jsonb_build_object(
    'timezone', (select p.timezone from public.profiles p where p.user_id = v_uid),
    'habits',   (select count(*) from public.habits h where h.user_id = v_uid),
    'rules',    (select count(*) from public.score_rules r
                 where r.user_id = v_uid and r.effective_to is null));
end;
$$;

-- Save one value for one day. Validates the value against the habit, merges it
-- into the day, and returns the whole day row with its fresh score.
-- Passing null, false, '', or [] removes the key. Returns null if that leaves
-- nothing to remove (the day has no row yet).
create or replace function public.set_entry(p_date date, p_key text, p_value jsonb)
returns public.day_logs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_habit public.habits;
  v_type  text;
  v_num   numeric;
  v_text  text;
  v_clear boolean := p_value is null or p_value = 'null'::jsonb;
  v_row   public.day_logs;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  perform public.assert_loggable_date(v_uid, p_date);

  select * into v_habit from public.habits h where h.user_id = v_uid and h.key = p_key;
  if not found then
    raise exception 'Unknown habit "%".', p_key using errcode = '22023';
  end if;

  if not v_clear then
    v_type := jsonb_typeof(p_value);
    case v_habit.input_type
      when 'check' then
        if v_type <> 'boolean' then
          raise exception '"%" takes true or false.', v_habit.label using errcode = '22023';
        end if;
        v_clear := p_value = 'false'::jsonb;

      when 'number', 'stepper', 'rating' then
        if v_type <> 'number' then
          raise exception '"%" takes a number.', v_habit.label using errcode = '22023';
        end if;
        v_num := (p_value #>> '{}')::numeric;
        if (v_habit.min_value is not null and v_num < v_habit.min_value)
           or (v_habit.max_value is not null and v_num > v_habit.max_value) then
          raise exception '"%" must be between % and %.',
            v_habit.label, v_habit.min_value, v_habit.max_value using errcode = '22023';
        end if;
        if v_habit.input_type = 'rating' and v_num <> trunc(v_num) then
          raise exception '"%" takes a whole number.', v_habit.label using errcode = '22023';
        end if;

      when 'select' then
        if v_type <> 'string' or not ((p_value #>> '{}') = any (v_habit.options)) then
          raise exception '"%" takes one of: %.',
            v_habit.label, array_to_string(v_habit.options, ', ') using errcode = '22023';
        end if;

      when 'multi' then
        if v_type <> 'array' or exists (
             select 1 from jsonb_array_elements(p_value) as e(v)
             where jsonb_typeof(e.v) <> 'string' or not ((e.v #>> '{}') = any (v_habit.options))) then
          raise exception '"%" takes a list from: %.',
            v_habit.label, array_to_string(v_habit.options, ', ') using errcode = '22023';
        end if;
        -- De-duplicate and store in the habit's own option order.
        select coalesce(jsonb_agg(to_jsonb(o.opt) order by o.ord), '[]'::jsonb) into p_value
        from unnest(v_habit.options) with ordinality as o(opt, ord)
        where p_value ? o.opt;
        v_clear := jsonb_array_length(p_value) = 0;

      when 'text' then
        if v_type <> 'string' then
          raise exception '"%" takes text.', v_habit.label using errcode = '22023';
        end if;
        v_text := btrim(p_value #>> '{}');
        if char_length(v_text) > 500 then
          raise exception '"%" is limited to 500 characters.', v_habit.label using errcode = '22023';
        end if;
        v_clear := v_text = '';
        p_value := to_jsonb(v_text);

      when 'time' then
        if v_type <> 'string' or (p_value #>> '{}') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
          raise exception '"%" takes a time like 06:45.', v_habit.label using errcode = '22023';
        end if;

      else
        raise exception 'Habit "%" has an unsupported type.', p_key using errcode = '22023';
    end case;
  end if;

  if v_clear then
    update public.day_logs d
       set data = d.data - p_key
     where d.user_id = v_uid and d.log_date = p_date
    returning d.* into v_row;
    return v_row;
  end if;

  insert into public.day_logs as d (user_id, log_date, data)
  values (v_uid, p_date, jsonb_build_object(p_key, p_value))
  on conflict (user_id, log_date) do update
    set data = d.data || jsonb_build_object(p_key, p_value)
  returning d.* into v_row;
  return v_row;
end;
$$;

-- Set or clear the day type. Returns the day row (null if clearing a day with no row).
create or replace function public.set_day_type(p_date date, p_day_type text)
returns public.day_logs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.day_logs;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  perform public.assert_loggable_date(v_uid, p_date);

  if p_day_type is null then
    update public.day_logs d set day_type = null
     where d.user_id = v_uid and d.log_date = p_date
    returning d.* into v_row;
    return v_row;
  end if;

  insert into public.day_logs as d (user_id, log_date, day_type)
  values (v_uid, p_date, p_day_type)
  on conflict (user_id, log_date) do update set day_type = excluded.day_type
  returning d.* into v_row;
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- Scoring changes (signed-in owner, or admin SQL with no user)
-- ---------------------------------------------------------------------------

-- Replace a rule from a date onward. The old version keeps scoring every day
-- before that date; days from that date are re-scored immediately.
-- p_changes may contain: meter_slot, label, points, kind, habit_keys,
-- threshold, at_or_before, option_value. p_effective_from defaults to today.
create or replace function public.revise_rule(
  p_rule_id uuid, p_changes jsonb, p_effective_from date default null)
returns public.score_rules
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_old    public.score_rules;
  v_new    public.score_rules;
  v_tz     text;
  v_from   date;
begin
  select * into v_old from public.score_rules r where r.id = p_rule_id for update;
  if not found or (v_caller is not null and v_old.user_id <> v_caller) then
    raise exception 'Rule % not found.', p_rule_id using errcode = 'P0002';
  end if;
  if v_old.effective_to is not null then
    raise exception 'Rule % was retired on %; revise its current version instead.',
      p_rule_id, v_old.effective_to using errcode = '22023';
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' or exists (
       select 1 from jsonb_object_keys(p_changes) as k(name)
       where k.name not in ('meter_slot', 'label', 'points', 'kind', 'habit_keys',
                            'threshold', 'at_or_before', 'option_value')) then
    raise exception 'Changes must be an object using only: meter_slot, label, points, kind, habit_keys, threshold, at_or_before, option_value.'
      using errcode = '22023';
  end if;

  select p.timezone into v_tz from public.profiles p where p.user_id = v_old.user_id;
  v_from := coalesce(p_effective_from, (now() at time zone coalesce(v_tz, 'UTC'))::date);
  if v_from <= v_old.effective_from then
    raise exception 'The new version must start after % (when the current one started).',
      v_old.effective_from using errcode = '22023';
  end if;

  update public.score_rules set effective_to = v_from - 1 where id = v_old.id;

  insert into public.score_rules
    (user_id, meter_slot, label, points, kind, habit_keys,
     threshold, at_or_before, option_value, effective_from)
  values (
    v_old.user_id,
    coalesce((p_changes ->> 'meter_slot')::smallint, v_old.meter_slot),
    coalesce(p_changes ->> 'label', v_old.label),
    coalesce((p_changes ->> 'points')::numeric, v_old.points),
    coalesce(p_changes ->> 'kind', v_old.kind),
    coalesce((select array_agg(x.k) from jsonb_array_elements_text(p_changes -> 'habit_keys') as x(k)),
             v_old.habit_keys),
    case when p_changes ? 'threshold'    then (p_changes ->> 'threshold')::numeric else v_old.threshold end,
    case when p_changes ? 'at_or_before' then (p_changes ->> 'at_or_before')::time else v_old.at_or_before end,
    case when p_changes ? 'option_value' then p_changes ->> 'option_value'          else v_old.option_value end,
    v_from)
  returning * into v_new;

  update public.day_logs d set data = d.data
   where d.user_id = v_old.user_id and d.log_date >= v_from;

  return v_new;
end;
$$;

-- Re-score a date range (the trigger does the work). Signed-in users touch only
-- their own days; admin SQL with no user touches everyone's.
create or replace function public.recompute_scores(p_from date, p_to date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_count  integer;
begin
  update public.day_logs d set data = d.data
   where d.log_date between p_from and p_to
     and (v_caller is null or d.user_id = v_caller);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- One-off: make room for the v1 (Notion) history before importing it
-- ---------------------------------------------------------------------------

-- v1 tracked Deep Work, Upskilling and Business hours separately, and its focus
-- point counted Deep Work + Upskilling only. This keeps those as archived habits
-- and dates the scoring so imported days score exactly as they did in v1.
create or replace function public.prepare_v1_import(
  p_user uuid, p_cutover date default date '2026-12-08')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.score_rules;
begin
  perform public.seed_starter(p_user);

  insert into public.habits
    (user_id, key, label, section, input_type, unit, step, min_value, max_value,
     polarity, placement, sort_order, archived)
  values
    (p_user, 'deep_work_hrs',  'Deep work (v1)',  'Archived', 'stepper', 'h', 0.5, 0, 24, 'good', 'more', 900, true),
    (p_user, 'upskilling_hrs', 'Upskilling (v1)', 'Archived', 'stepper', 'h', 0.5, 0, 24, 'good', 'more', 910, true),
    (p_user, 'business_hrs',   'Business (v1)',   'Archived', 'stepper', 'h', 0.5, 0, 24, 'good', 'more', 920, true)
  on conflict (user_id, key) do nothing;

  if not exists (
    select 1 from public.score_rules r
    where r.user_id = p_user and r.habit_keys = array['deep_work_hrs', 'upskilling_hrs']) then

    select * into v_current from public.score_rules r
    where r.user_id = p_user and r.meter_slot = 9 and r.kind = 'sum_gte' and r.effective_to is null
    order by r.effective_from desc
    limit 1;

    if found and v_current.effective_from < p_cutover then
      update public.score_rules set effective_from = p_cutover where id = v_current.id;
    end if;

    insert into public.score_rules
      (user_id, meter_slot, label, points, kind, habit_keys, threshold, effective_from, effective_to)
    values
      (p_user, 9, 'Deep work + upskilling 3h+ (v1)', 1.0, 'sum_gte',
       array['deep_work_hrs', 'upskilling_hrs'], 3, date '2000-01-01', p_cutover - 1);
  end if;

  update public.day_logs d set data = d.data
   where d.user_id = p_user and d.log_date < p_cutover;

  return jsonb_build_object('cutover', p_cutover, 'legacy_habits', 3);
end;
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles    enable row level security;
alter table public.habits      enable row level security;
alter table public.score_rules enable row level security;
alter table public.day_logs    enable row level security;

drop policy if exists "own profile: read" on public.profiles;
create policy "own profile: read" on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "own profile: update" on public.profiles;
create policy "own profile: update" on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own habits: read" on public.habits;
create policy "own habits: read" on public.habits
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "own habits: add" on public.habits;
create policy "own habits: add" on public.habits
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "own habits: edit" on public.habits;
create policy "own habits: edit" on public.habits
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own rules: read" on public.score_rules;
create policy "own rules: read" on public.score_rules
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "own days: read" on public.day_logs;
create policy "own days: read" on public.day_logs
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Privileges: explicit, so nothing depends on platform defaults
-- ---------------------------------------------------------------------------

revoke all on table public.profiles, public.habits, public.score_rules,
                    public.day_logs, public.day_entries
  from anon, authenticated;

grant select on table public.profiles, public.habits, public.score_rules,
                      public.day_logs, public.day_entries
  to authenticated;
grant update (timezone) on table public.profiles to authenticated;
grant insert (key, label, section, input_type, options, unit, step, min_value, max_value,
              show_when, polarity, placement, sort_order)
  on table public.habits to authenticated;
grant update (label, section, options, unit, step, min_value, max_value,
              show_when, polarity, placement, sort_order, archived)
  on table public.habits to authenticated;
-- No client inserts/updates/deletes on day_logs or score_rules: writes go
-- through the functions below, which validate and keep scoring consistent.

revoke all on function public.compute_day_score(uuid, date, jsonb)  from public, anon, authenticated;
revoke all on function public.day_logs_apply_score()                from public, anon, authenticated;
revoke all on function public.assert_loggable_date(uuid, date)      from public, anon, authenticated;
revoke all on function public.seed_starter(uuid)                    from public, anon, authenticated;
revoke all on function public.prepare_v1_import(uuid, date)         from public, anon, authenticated;

revoke all on function public.bootstrap_user(text)                  from public, anon;
revoke all on function public.set_entry(date, text, jsonb)          from public, anon;
revoke all on function public.set_day_type(date, text)              from public, anon;
revoke all on function public.revise_rule(uuid, jsonb, date)        from public, anon;
revoke all on function public.recompute_scores(date, date)          from public, anon;

grant execute on function public.bootstrap_user(text)               to authenticated;
grant execute on function public.set_entry(date, text, jsonb)       to authenticated;
grant execute on function public.set_day_type(date, text)           to authenticated;
grant execute on function public.revise_rule(uuid, jsonb, date)     to authenticated;
grant execute on function public.recompute_scores(date, date)       to authenticated;

-- Tell the Supabase API to pick up the new tables and functions.
notify pgrst, 'reload schema';
