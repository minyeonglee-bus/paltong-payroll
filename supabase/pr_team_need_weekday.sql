-- Owner 2026-12-24: "당분간 금토 및 공휴일 관계없이 일반 평일 스케줄로 짜줘"
-- Kitchen 3, riders 3, hall 2 every day. Applied to the database 2026-12-24.
create or replace function public.pr_team_need(p_team text, p_day date) returns int
language sql stable security definer set search_path to 'public' as $$
  select case
    when p_day in (date '2026-12-31', date '2027-01-01') then 0          -- store closed (overrides.json "closed")
    -- owner 2026-12-24: for now, weekday staffing every day (no Fri/Sat or holiday-eve extra)
    else case p_team when 'kitchen' then 3 when 'riders' then 3 when 'hall' then 2 else 0 end end $$;

-- pr_auto_schedule: a 3rd round gives one extra day off while a day still has more people than needed,
-- so the kitchen stays at 3 instead of 4 (the function itself lives only in the database).
--   for rnd in 1..3 loop ... continue when noff >= rnd or rnd > p.target_off + 1;

-- To undo, restore the previous pr_team_need:
-- create or replace function public.pr_team_need(p_team text, p_day date) returns int
-- language sql stable security definer set search_path to 'public' as $$
--   select case
--     when p_day in (date '2026-12-31', date '2027-01-01') then 0          -- store closed (overrides.json "closed")
--     when p_team = 'kitchen' then case when extract(isodow from p_day) in (5, 6)
--          or exists (select 1 from public.pr_holidays h where h.day = p_day + 1) then 5 else 3 end
--     when p_team = 'riders' then case when extract(isodow from p_day) in (5, 6) then 4 else 3 end
--     when p_team = 'hall' then case when extract(isodow from p_day) in (5, 6)
--          or exists (select 1 from public.pr_holidays h where h.day = p_day + 1) then 3 else 2 end
--     else 0 end $$;
-- and in pr_auto_schedule: "for rnd in 1..2 loop" / "rnd > p.target_off", and WEEKDAY_ONLY = False in tools/schedule/solve.py.
