-- Suspension (정직) = the employee's next N scheduled WORK days (default 7), not 7 calendar days.
-- Rest days in between stay as rest days, e.g. off · 정직 · 정직 · off · 정직 ... (owner 2026-12-09).
-- p_days: exact suspension dates (each must be a scheduled work day) — the owner may pick days when
-- the other hall staff work, so the suspended employee only works on their days off. Otherwise the next N work days.
-- Suspension days stay shift 'off' in pr_plan (unpaid, no work) and are marked by an approved
-- pr_sil_req row with note 'pr_suspend' → the app shows them as "정직 / Suspended".
-- Undo (void the notice): pr_suspend_undo_trg restores only the suspension days from the backup.

-- New name so the old pr_suspend_apply(uuid, uuid, text) (7 calendar days) stays as it was.
create or replace function public.pr_suspend_apply_days(p_emp uuid, p_ir uuid, p_basis text, p_workdays int default 7, p_days date[] default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  w public.pr_suspend_watch; ir public.pr_warnings; nm text;
  d0 date := (now() at time zone 'Asia/Manila')::date + 1; d1 date;
  sdays date[]; bk jsonb; ids uuid[] := '{}'; lid uuid; d date; wid uuid; sid uuid;
  lst text; lst_ko text; n int := greatest(1, least(coalesce(p_workdays, 7), 7));
begin
  select * into w from public.pr_suspend_watch where employee_id = p_emp;
  if w.employee_id is null then return jsonb_build_object('ok', false, 'err', 'not on watch list'); end if;
  if w.fired_at is not null then return jsonb_build_object('ok', false, 'err', 'already suspended'); end if;
  select * into ir from public.pr_warnings where id = p_ir and employee_id = p_emp and kind = 'ir' and status = 'active';
  if ir.id is null then return jsonb_build_object('ok', false, 'err', 'IR not found / not active'); end if;
  if ir.created_at < w.since then return jsonb_build_object('ok', false, 'err', 'IR is older than the watch'); end if;
  if exists (select 1 from public.pr_suspensions where ir_id = p_ir) then return jsonb_build_object('ok', false, 'err', 'already done'); end if;
  select name into nm from public.pr_employees where id = p_emp;

  -- next n scheduled work days from tomorrow (within 60 days)
  if p_days is not null then
    n := coalesce(array_length(p_days, 1), 0);
    if n < 1 or n > 7 then return jsonb_build_object('ok', false, 'err', 'p_days: 1-7 days'); end if;
    select array_agg(distinct x order by x) into sdays from unnest(p_days) x;
    if array_length(sdays, 1) <> n then return jsonb_build_object('ok', false, 'err', 'p_days has duplicates'); end if;
    if sdays[1] < d0 then return jsonb_build_object('ok', false, 'err', 'p_days must start tomorrow or later'); end if;
    if exists (select 1 from unnest(sdays) x left join public.pr_plan p on p.employee_id = p_emp and p.day = x
               where p.shift is null or p.shift in ('off', 'sil')) then
      return jsonb_build_object('ok', false, 'err', 'every p_days date must be a scheduled work day');
    end if;
  else
  select array_agg(day order by day) into sdays from (
    select p.day from public.pr_plan p
     where p.employee_id = p_emp and p.day between d0 and d0 + 60
       and p.shift is not null and p.shift not in ('off', 'sil')
     order by p.day limit n) x;
  end if;
  if sdays is null or array_length(sdays, 1) < n then
    return jsonb_build_object('ok', false, 'err', 'not enough scheduled work days in the next 60 days', 'found', coalesce(array_length(sdays, 1), 0));
  end if;
  d0 := sdays[1]; d1 := sdays[n];

  select coalesce(jsonb_agg(jsonb_build_object('day', p.day, 'shift', p.shift) order by p.day), '[]') into bk
    from public.pr_plan p where p.employee_id = p_emp and p.day between d0 and d1;

  foreach d in array sdays loop
    update public.pr_plan set shift = 'off', updated_at = now() where employee_id = p_emp and day = d;
    insert into public.pr_sil_req (employee_id, day, reason, status, decided_at, note, kind)
      values (p_emp, d, 'Suspension (정직) — IR ' || to_char(ir.day, 'MM/DD'), 'approved', now(), 'pr_suspend', 'off') returning id into lid;
    ids := ids || lid;
  end loop;

  select string_agg(to_char(x, 'Mon DD'), ', ' order by x), string_agg(to_char(x, 'MM/DD'), ', ' order by x)
    into lst, lst_ko from unnest(sdays) x;

  insert into public.pr_warnings (employee_id, day, cat, detail, order_no, action, counted, proof, issued_at, status, kind, created_by)
  values (p_emp, (now() at time zone 'Asia/Manila')::date, ir.cat,
    left('Notice of Suspension. You received a final written warning ("last chance") on Nov 30, 2026. A new Incident Report was issued on '
      || to_char(ir.day, 'Mon DD') || ': ' || left(trim(split_part(coalesce(ir.detail, ''), E'\n', 1)), 300) || '. '
      || case when ir.explain is null then 'No explanation was submitted by the 5-day deadline, so the right to explain is deemed waived. '
              else 'Your explanation was reviewed and does not show a store- or work-related cause. ' end
      || '/ 정직 통지: 11/30 마지막 기회 서면 경고 뒤 ' || to_char(ir.day, 'MM/DD') || ' IR — '
      || case when ir.explain is null then '5일 기한까지 해명 없음 (해명 권리 포기로 봄). ' else '해명 검토 결과 가게·업무 사유 아님. ' end
      || coalesce(p_basis, ''), 1000),
    ir.order_no,
    'Suspension: ' || n || ' WORK DAYS (counted in scheduled work days, not calendar days; not consecutive), without pay — '
      || lst || ', ' || to_char(d1, 'YYYY') || '. Only these ' || n || ' dates are suspension. All other days follow the schedule as usual '
      || '(work or rest day). Last suspension day: ' || to_char(d1, 'Mon DD') || '. The days are split so the hall stays covered. '
      || 'If there is another violation after this, dismissal proceedings may follow. / 정직 ' || n
      || '일 — 근무일 기준(달력일 아님, 연속 아님), 무급: ' || lst_ko || '. 이 ' || n || '일만 정직, 나머지 날은 스케줄대로 (근무 또는 휴무). '
      || '마지막 정직일 ' || to_char(d1, 'MM/DD') || '. 홀 인원 유지를 위해 나눠서 진행. 이후 또 위반 시 해고 절차 진행 가능.',
    false, coalesce(ir.proof, '[]'::jsonb), now(), 'active', 'warning', null)
  returning id into wid;

  insert into public.pr_suspensions (employee_id, ir_id, start_day, end_day, backup, leave_ids, warning_id, basis)
    values (p_emp, p_ir, d0, d1, bk, ids, wid, p_basis) returning id into sid;
  update public.pr_suspend_watch set fired_at = now() where employee_id = p_emp;

  perform public.pr_notify('⛔ 정직 ' || n || '일 · ' || nm || E'\n' || lst_ko || E'\n' || to_char(ir.day, 'MM/DD')
    || E' IR 근거 · 스케줄 정직(무급), 사이 휴무 그대로\n해명이 납득되면 경고 카드에서 이 정직 통지를 무효로 → 스케줄 원래대로');
  return jsonb_build_object('ok', true, 'suspension', sid, 'warning', wid, 'days', to_jsonb(sdays), 'from', d0, 'to', d1);
end $function$;

revoke all on function public.pr_suspend_apply_days(uuid, uuid, text, int, date[]) from public, anon, authenticated;

-- Undo: restore ONLY the suspension days (days in between may have been changed since).
create or replace function public.pr_suspend_undo_trg()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare s public.pr_suspensions; dd date; sh text; nm text; uid uuid; tm date := (now() at time zone 'Asia/Manila')::date;
begin
  if new.status = 'void' and old.status is distinct from 'void' then
    select * into s from public.pr_suspensions where warning_id = new.id and undone_at is null;
    if s.id is null then return null; end if;
    select name into nm from public.pr_employees where id = s.employee_id;
    select user_id into uid from public.staff where lower(trim(name)) = lower(trim(nm)) and role = 'staff' limit 1;
    for dd in select r.day from public.pr_sil_req r where r.id = any (s.leave_ids) and r.day > tm order by r.day loop
      sh := null;
      select x->>'shift' into sh from jsonb_array_elements(s.backup) x where (x->>'day')::date = dd;
      update public.pr_plan set shift = sh, updated_at = now() where employee_id = s.employee_id and day = dd;
      if uid is not null then
        update public.shifts set shift = case when sh = 'sil' then 'off' else sh end, updated_at = now() where user_id = uid and day = dd;
      end if;
    end loop;
    update public.pr_sil_req set status = 'cancelled' where id = any (s.leave_ids) and day > tm;
    update public.pr_suspensions set undone_at = now() where id = s.id;
    update public.pr_suspend_watch set fired_at = null where employee_id = s.employee_id;
    perform public.pr_notify('↩️ 정직 취소 · ' || nm || E'\n남은 정직일 스케줄 원래대로 (그날 다른 사람 근무는 확인 필요)');
  end if;
  return null;
end $function$;
