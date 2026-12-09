-- Growth Hub v2 · migration 0002_bedtime_rule_and_revised_scoring
--
-- The owner's revised daily score, in force from 15 Dec 2026 (DECISIONS.md 50–53):
--   1  Asleep by 23:30 ½ · Wake by 6:30 ½     6  Face exercises ½ · Vocal training ½
--   2  Sunlight ½ · Bed stretching ½           7  Protein goal ½ · Sugar or dairy free ½
--   3  Gym 1                                   8  Book or podcast 1
--   4  Cardio 1 (Run, HIIT, Football, Terrace) 9  Deep work 4h+ 1 (FDE + HexaHang)
--   5  Core or quads 1                        10  Biggest win 1
--
-- It adds:
--   * a rule kind, bedtime_lte, for bedtimes: the day turns at noon, so 00:30 is
--     later than 23:30, where an ordinary time comparison would call it earlier
--   * apply_scoring_v2(user): retires the rules in force on 14 Dec 2026 and adds the
--     new ones from 15 Dec. Days before then keep the score they earned.
--   * prepare_v1_import, fixed to find the focus rule in force on the cutover date
--     rather than the current one, so the v1 history import still scores old days
--     the v1 way after this change
--
-- Apply once: Supabase dashboard -> SQL Editor -> paste -> Run. Re-running is safe.
-- It applies the new rules to every existing account (only the owner's). Never edit
-- this file after it has been applied; add 0003_<what>.sql instead.

-- ---------------------------------------------------------------------------
-- The bedtime rule kind
-- ---------------------------------------------------------------------------

alter table public.score_rules drop constraint if exists score_rules_kind;
alter table public.score_rules add constraint score_rules_kind check (
  kind in ('any_true', 'sum_gte', 'time_lte', 'bedtime_lte', 'text_present', 'option_selected'));

alter table public.score_rules drop constraint if exists score_rules_params;
alter table public.score_rules add constraint score_rules_params check (
      (kind = 'sum_gte')                       = (threshold is not null)
  and (kind in ('time_lte', 'bedtime_lte'))    = (at_or_before is not null)
  and (kind = 'option_selected')               = (option_value is not null));

-- Same as 0001's, plus bedtime_lte: both times are moved back 12 hours before
-- comparing, so the evening runs 12:00 -> 23:59 -> 00:00 -> 11:59.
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
        when 'bedtime_lte' then coalesce((
          select bool_or(((p_data ->> u.k)::time - interval '12 hours') <= (r.at_or_before - interval '12 hours'))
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

-- ---------------------------------------------------------------------------
-- The revised score, from 15 Dec 2026
-- ---------------------------------------------------------------------------

-- Retire every rule still in force on 14 Dec 2026 and add the revised set from
-- 15 Dec, then re-score any day already logged from the 15th. Returns the number
-- of rules added: 14, or 0 if this user already has them.
create or replace function public.apply_scoring_v2(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from  date := date '2026-12-15';
  v_added integer;
begin
  if exists (select 1 from public.score_rules r where r.user_id = p_user and r.effective_from = v_from) then
    return 0;
  end if;

  update public.score_rules r
     set effective_to = v_from - 1
   where r.user_id = p_user
     and r.effective_from < v_from
     and (r.effective_to is null or r.effective_to >= v_from);

  insert into public.score_rules
    (user_id, meter_slot, label, points, kind, habit_keys, threshold, at_or_before, effective_from)
  values
    (p_user, 1,  'Asleep by 23:30',     0.5, 'bedtime_lte',  array['sleep_time'],                                       null, time '23:30', v_from),
    (p_user, 1,  'Wake by 6:30',        0.5, 'time_lte',     array['wake_time'],                                        null, time '06:30', v_from),
    (p_user, 2,  'Sunlight',            0.5, 'any_true',     array['morning_sunlight'],                                 null, null,         v_from),
    (p_user, 2,  'Bed stretching',      0.5, 'any_true',     array['stretching'],                                       null, null,         v_from),
    (p_user, 3,  'Gym',                 1.0, 'any_true',     array['gym'],                                              null, null,         v_from),
    (p_user, 4,  'Cardio',              1.0, 'any_true',     array['running', 'hiit', 'football', 'terrace_workout'],   null, null,         v_from),
    (p_user, 5,  'Core or quads',       1.0, 'any_true',     array['core', 'quads'],                                    null, null,         v_from),
    (p_user, 6,  'Face exercises',      0.5, 'any_true',     array['face_exercises'],                                   null, null,         v_from),
    (p_user, 6,  'Vocal training',      0.5, 'any_true',     array['vocal_training'],                                   null, null,         v_from),
    (p_user, 7,  'Protein goal',        0.5, 'any_true',     array['protein_goal'],                                     null, null,         v_from),
    (p_user, 7,  'Sugar or dairy free', 0.5, 'any_true',     array['sugar_free', 'dairy_free'],                         null, null,         v_from),
    (p_user, 8,  'Book or podcast',     1.0, 'any_true',     array['book_reading', 'podcast'],                          null, null,         v_from),
    (p_user, 9,  'Deep work 4h+',       1.0, 'sum_gte',      array['focus_fde_hrs', 'focus_hexahang_hrs'],              4,    null,         v_from),
    (p_user, 10, 'Biggest win',         1.0, 'text_present', array['biggest_win'],                                      null, null,         v_from);
  get diagnostics v_added = row_count;

  -- The trigger re-scores each touched day against the rules in force on its date.
  update public.day_logs d set data = d.data
   where d.user_id = p_user and d.log_date >= v_from;

  return v_added;
end;
$$;

-- ---------------------------------------------------------------------------
-- v1 import: find the focus rule in force on the cutover date
-- ---------------------------------------------------------------------------

-- Same as 0001's, except for which focus rule it re-dates. 0001 took the rule still
-- in force today; after apply_scoring_v2 that is the new "Deep work 4h+", and the old
-- "Focused 3h+" would have overlapped the v1 rule, giving v1 days two slot-9 rules.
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
    where r.user_id = p_user and r.meter_slot = 9 and r.kind = 'sum_gte'
      and r.effective_from <= p_cutover
      and (r.effective_to is null or r.effective_to >= p_cutover)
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
-- Privileges: internal functions stay out of the API
-- ---------------------------------------------------------------------------

revoke all on function public.compute_day_score(uuid, date, jsonb) from public, anon, authenticated;
revoke all on function public.apply_scoring_v2(uuid)               from public, anon, authenticated;
revoke all on function public.prepare_v1_import(uuid, date)        from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Apply the revised score to every existing account (on the live project: the owner's)
-- ---------------------------------------------------------------------------

select public.apply_scoring_v2(u.user_id)
from (select distinct r.user_id from public.score_rules r) as u;

notify pgrst, 'reload schema';
