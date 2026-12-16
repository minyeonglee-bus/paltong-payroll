-- Kitchen re-selects its Dec 31 shift (owner 2026-12-16 20:39):
--   08:00–15:00 watch the store / clean / prep (not open for business) · max 1 · ₱3,000
--   15:00–03:00 · max 2 · ₱5,000 (basic + incentive)      17:00–05:00 · max 2 · ₱5,000
-- Kitchen answers with p_choice = 'work:<shift>' or 'off'. Hall / riders keep the single 17-5 shift; the 8-person cap
-- counted 3 kitchen staff, so without the kitchen it is 5 (still full). 1/1 is unchanged.
-- Earlier kitchen answers are kept under event 'ny2027_old'. pr_plan is not touched until each person picks again.
alter table public.pr_event_resp add column if not exists slot text;

create or replace function public.pr_event_slot_max(p_event text, p_day date, p_slot text) returns int language sql immutable as $$
  select case when p_event = 'ny2027' and p_day = date '2026-12-31'
    then case p_slot when '8-15' then 1 when '15-3' then 2 when '17-5' then 2 end end
$$;
create or replace function public.pr_event_is_kitchen(p_emp uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select public.pr_team_of(name) = 'kitchen' from public.pr_employees where id = p_emp), false)
$$;
revoke all on function public.pr_event_is_kitchen(uuid) from public, anon, authenticated;

create or replace function public.pr_event_max(p_event text, p_day date) returns int language sql immutable as $$
  select case when p_event = 'ny2027' and p_day = date '2026-12-31' then 5
              when p_event = 'ny2027' and p_day = date '2027-01-01' then 2 end
$$;

create or replace function public.pr_emp_event_get(p_no text, p_pin text, p_event text)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare c record;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  return jsonb_build_object('ok', true,
    'resp', coalesce((select jsonb_agg(jsonb_build_object('day', to_char(r.day, 'YYYY-MM-DD'), 'choice', r.choice, 'slot', r.slot, 'at', r.updated_at,
        'shift', (select q.shift from public.pr_plan q where q.employee_id = r.employee_id and q.day = r.day)))
      from public.pr_event_resp r where r.event = p_event and r.employee_id = c.emp_id), '[]'::jsonb),
    'work', coalesce((select jsonb_object_agg(x.d, x.n) from (select to_char(day, 'YYYY-MM-DD') d, count(*) n from public.pr_event_resp
      where event = p_event and choice = 'work' and slot is null group by day) x), '{}'::jsonb),
    'slots', coalesce((select jsonb_object_agg(x.slot, x.n) from (select slot, count(*) n from public.pr_event_resp
      where event = p_event and day = date '2026-12-31' and choice = 'work' and slot is not null group by slot) x), '{}'::jsonb),
    'max', jsonb_build_object('2026-12-31', public.pr_event_max(p_event, date '2026-12-31'), '2027-01-01', public.pr_event_max(p_event, date '2027-01-01')));
end $$;

create or replace function public.pr_emp_event_set(p_no text, p_pin text, p_event text, p_day date, p_choice text)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare c record; e public.pr_employees; sh text := public.pr_event_shift(p_event, p_day); prev text; pslot text; mine text; others text;
  mx int := public.pr_event_max(p_event, p_day); n int; td date := (now() at time zone 'Asia/Manila')::date;
  ch text := split_part(coalesce(p_choice, ''), ':', 1); sl text := nullif(split_part(coalesce(p_choice, ''), ':', 2), ''); kit boolean;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  if c.must_change then return jsonb_build_object('ok', false, 'err', 'must_change'); end if;
  if sh is null or ch not in ('work', 'off') then return jsonb_build_object('ok', false, 'err', 'bad_value'); end if;
  if p_day <= td then return jsonb_build_object('ok', false, 'err', 'ev_closed'); end if;
  select * into e from public.pr_employees where id = c.emp_id;
  if e.resigned_on is not null then return jsonb_build_object('ok', false, 'err', 'resigned'); end if;
  kit := p_day = date '2026-12-31' and public.pr_event_is_kitchen(c.emp_id);
  if kit and ch = 'work' then
    mx := public.pr_event_slot_max(p_event, p_day, sl);
    if mx is null then return jsonb_build_object('ok', false, 'err', 'ev_pick'); end if;   -- old app version: reload and pick a shift
    sh := sl;
  elsif sl is not null then return jsonb_build_object('ok', false, 'err', 'bad_value');
  end if;
  perform pg_advisory_xact_lock(hashtext('pr_event:' || p_event || p_day::text));
  select r.choice, r.slot into prev, pslot from public.pr_event_resp r where r.event = p_event and r.day = p_day and r.employee_id = c.emp_id;
  if prev is not distinct from ch and pslot is not distinct from sl then return jsonb_build_object('ok', true); end if;
  if ch = 'work' and mx is not null
     and (select count(*) from public.pr_event_resp where event = p_event and day = p_day and choice = 'work' and slot is not distinct from sl and employee_id <> c.emp_id) >= mx then
    return jsonb_build_object('ok', false, 'err', 'ev_full', 'max', mx);
  end if;
  insert into public.pr_event_resp (event, day, employee_id, choice, slot) values (p_event, p_day, c.emp_id, ch, sl)
    on conflict (event, day, employee_id) do update set choice = excluded.choice, slot = excluded.slot, updated_at = now();
  if not exists (select 1 from public.pr_plan q where q.employee_id = c.emp_id and q.day = p_day and q.shift = 'sil') then
    insert into public.pr_plan (day, employee_id, shift) values (p_day, c.emp_id, case when ch = 'work' then sh else 'off' end)
      on conflict (day, employee_id) do update set shift = excluded.shift;
  end if;
  perform public.pr_event_assign(p_event, p_day);
  select q.shift into mine from public.pr_plan q where q.employee_id = c.emp_id and q.day = p_day;
  -- the spot count in the push: the shift just picked, or (off) the shift that was left
  select count(*) into n from public.pr_event_resp where event = p_event and day = p_day and choice = 'work'
     and slot is not distinct from (case when ch = 'off' then pslot else sl end);
  if kit and ch = 'off' then mx := public.pr_event_slot_max(p_event, p_day, pslot); end if;
  select string_agg(pe.name || ' ' || q.shift, ', ' order by q.shift) into others from public.pr_event_resp r
    join public.pr_employees pe on pe.id = r.employee_id join public.pr_plan q on q.employee_id = r.employee_id and q.day = r.day
   where r.event = p_event and r.day = p_day and r.choice = 'work' and (not kit or r.slot is not null);
  begin
    perform public.pr_notify(
      case when prev = 'work' and ch = 'off' and mx is not null and n < mx
           then '🎆 ' || to_char(p_day, 'MM/DD') || coalesce(' 주방 ' || pslot, '') || ' 자리 ' || (mx - n) || '개 남음 · ' || e.name || ' 빠짐'
           else '🎆 연말 근무 응답 · ' || e.name end
      || E'\n' || to_char(p_day, 'MM/DD') || ' '
      || case when ch = 'work' then '근무 원함 (' || coalesce(mine, sh) || ')' else '휴무 원함' end
      || case when prev is not null then ' (변경)' else '' end
      || case when mx is not null then ' · ' || n || '/' || mx || case when n >= mx then ' 마감' else '' end else '' end
      || E'\n' || case when kit then '주방 ' else '' end || '근무: ' || coalesce(others, '없음'));
  exception when others then null; end;
  return jsonb_build_object('ok', true, 'shift', mine);
end $$;

-- ask the kitchen again: park the old 12/31 answers (runs once — new answers always have a slot or come after this)
update public.pr_event_resp r set event = 'ny2027_old'
 where r.event = 'ny2027' and r.day = date '2026-12-31' and r.slot is null and public.pr_event_is_kitchen(r.employee_id)
   and not exists (select 1 from public.pr_event_resp o where o.event = 'ny2027_old' and o.day = r.day);
