-- 정직 7일 = 스케줄 비우기 (사장님 2026-11-30 19:27–19:29)
-- "마지막 기회" 통지를 받은 직원이 IR을 한 번 더 받고, 해명이 일반 사유(교통·늦잠·몰랐다·확인 안 했다·사과만·미제출)면
-- → 해명 제출(또는 5일 기한) 다음 날부터 7일 스케줄 OFF + 정직 통지서(경고, counted false) + 사장님 푸시.
-- 가게·업무 문제(앱 안 됨, 와이파이·기기 고장, 지시·스케줄 변경 등)면 정직 안 함 → 사장님 확인.
-- 판단은 매일 09:17 예약 작업(경고 자동 이관)이 하고, 정직이 맞으면 pr_suspend_apply()를 부름.
-- 사장님이 그 정직 통지(경고)를 무효로 하면 아직 안 지난 날의 스케줄이 원래대로 돌아감.

create table if not exists public.pr_suspend_watch (
  employee_id uuid primary key references public.pr_employees(id) on delete cascade,
  since timestamptz not null default now(),          -- 이 시각 뒤에 나온 IR만 대상
  note text,
  fired_at timestamptz                               -- 정직 한 번 적용되면 채워짐 (다시 쓰려면 null로)
);
alter table public.pr_suspend_watch enable row level security;

create table if not exists public.pr_suspensions (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.pr_employees(id) on delete cascade,
  ir_id uuid references public.pr_warnings(id),
  start_day date not null,
  end_day date not null,
  backup jsonb not null default '[]',                -- [{day, shift}] 바꾸기 전 pr_plan
  leave_ids uuid[] not null default '{}',            -- 재계획용 approved 'off' 줄
  warning_id uuid references public.pr_warnings(id),
  basis text,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
alter table public.pr_suspensions enable row level security;

create or replace function public.pr_suspend_apply(p_emp uuid, p_ir uuid, p_basis text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  w public.pr_suspend_watch; ir public.pr_warnings; nm text;
  d0 date := (now() at time zone 'Asia/Manila')::date + 1; d1 date := d0 + 6;
  bk jsonb; ids uuid[] := '{}'; lid uuid; d date; cur text; wid uuid; sid uuid; changed int := 0;
  rng text; rng_ko text;
begin
  select * into w from public.pr_suspend_watch where employee_id = p_emp;
  if w.employee_id is null then return jsonb_build_object('ok', false, 'err', 'not on watch list'); end if;
  if w.fired_at is not null then return jsonb_build_object('ok', false, 'err', 'already suspended'); end if;
  select * into ir from public.pr_warnings where id = p_ir and employee_id = p_emp and kind = 'ir' and status = 'active';
  if ir.id is null then return jsonb_build_object('ok', false, 'err', 'IR not found / not active'); end if;
  if ir.created_at < w.since then return jsonb_build_object('ok', false, 'err', 'IR is older than the watch'); end if;
  if exists (select 1 from public.pr_suspensions where ir_id = p_ir) then return jsonb_build_object('ok', false, 'err', 'already done'); end if;
  select name into nm from public.pr_employees where id = p_emp;

  select coalesce(jsonb_agg(jsonb_build_object('day', p.day, 'shift', p.shift) order by p.day), '[]') into bk
    from public.pr_plan p where p.employee_id = p_emp and p.day between d0 and d1;

  for d in select generate_series(d0, d1, interval '1 day')::date loop
    cur := null;
    select shift into cur from public.pr_plan where employee_id = p_emp and day = d;
    continue when cur = 'sil';                        -- 이미 승인된 유급휴가(SIL·MPV)는 그대로
    insert into public.pr_plan (day, employee_id, shift, updated_at) values (d, p_emp, 'off', now())
      on conflict (day, employee_id) do update set shift = 'off', updated_at = now() where public.pr_plan.shift is distinct from 'off';
    -- approved 'off' → 매일 09:40 재계획이 빈자리를 채우고, 주간 계획도 이 날을 고정으로 둠
    insert into public.pr_sil_req (employee_id, day, reason, status, decided_at, note, kind)
      values (p_emp, d, 'Suspension (정직) — IR ' || to_char(ir.day, 'MM/DD'), 'approved', now(), 'pr_suspend', 'off') returning id into lid;
    ids := ids || lid; changed := changed + 1;
  end loop;

  rng := to_char(d0, 'Mon DD') || ' – ' || to_char(d1, 'Mon DD, YYYY');
  rng_ko := to_char(d0, 'MM/DD') || '–' || to_char(d1, 'MM/DD');
  insert into public.pr_warnings (employee_id, day, cat, detail, order_no, action, counted, proof, issued_at, status, kind, created_by)
  values (p_emp, (now() at time zone 'Asia/Manila')::date, ir.cat,
    left('Notice of Suspension. You received a final written warning ("last chance") on Nov 30, 2026. A new Incident Report was issued on '
      || to_char(ir.day, 'Mon DD') || ': ' || left(regexp_replace(coalesce(ir.detail, ''), '\s+', ' ', 'g'), 300)
      || ' Your explanation was reviewed' || case when ir.explain is null then ' (none was submitted by the deadline — the right to explain is deemed waived)' else '' end
      || ' and does not show a store- or work-related cause. / 정직 통지: 11/30 마지막 기회 서면 경고 뒤 ' || to_char(ir.day, 'MM/DD') || ' IR — 해명 검토 결과 가게·업무 사유 아님. '
      || coalesce(p_basis, ''), 1000),
    ir.order_no,
    'Suspension: no schedule for 7 days (' || rng || '), unpaid. If there is another violation after this, dismissal proceedings may follow. / 정직 7일: '
      || rng_ko || ' 스케줄 없음(무급). 이후 또 위반 시 해고 절차 진행 가능.',
    false, coalesce(ir.proof, '[]'::jsonb), now(), 'active', 'warning', null)
  returning id into wid;

  insert into public.pr_suspensions (employee_id, ir_id, start_day, end_day, backup, leave_ids, warning_id, basis)
    values (p_emp, p_ir, d0, d1, bk, ids, wid, p_basis) returning id into sid;
  update public.pr_suspend_watch set fired_at = now() where employee_id = p_emp;

  perform public.pr_notify('⛔ 정직 7일 · ' || nm || ' · ' || rng_ko || E'\n' || to_char(ir.day, 'MM/DD') || ' IR 해명 = 일반 사유 → 스케줄 OFF ' || changed
    || E'일 (09:40 재계획이 빈자리 채움)\n해명이 납득되면 경고 카드에서 이 정직 통지를 무효로 → 스케줄 원래대로');
  return jsonb_build_object('ok', true, 'suspension', sid, 'warning', wid, 'from', d0, 'to', d1, 'days_off', changed);
end $$;
revoke all on function public.pr_suspend_apply(uuid, uuid, text) from public, anon, authenticated;

-- 정직 통지를 무효로 하면 → 아직 안 지난 날(내일부터) 스케줄 되돌리기 + 재계획용 휴가 줄 취소
create or replace function public.pr_suspend_undo_trg() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare s public.pr_suspensions; dd date; sh text; nm text; uid uuid; tm date := (now() at time zone 'Asia/Manila')::date;
begin
  if new.status = 'void' and old.status is distinct from 'void' then
    select * into s from public.pr_suspensions where warning_id = new.id and undone_at is null;
    if s.id is null then return null; end if;
    select name into nm from public.pr_employees where id = s.employee_id;
    select user_id into uid from public.staff where lower(trim(name)) = lower(trim(nm)) and role = 'staff' limit 1;
    for dd in select generate_series(greatest(s.start_day, tm + 1), s.end_day, interval '1 day')::date loop
      sh := null;
      select x->>'shift' into sh from jsonb_array_elements(s.backup) x where (x->>'day')::date = dd;
      update public.pr_plan set shift = sh, updated_at = now() where employee_id = s.employee_id and day = dd;
      if uid is not null then   -- plan_to_shifts doesn't run inside a trigger → keep the Cash Book schedule in step
        update public.shifts set shift = case when sh = 'sil' then 'off' else sh end, updated_at = now() where user_id = uid and day = dd;
      end if;
    end loop;
    update public.pr_sil_req set status = 'cancelled' where id = any (s.leave_ids) and day > tm;
    update public.pr_suspensions set undone_at = now() where id = s.id;
    update public.pr_suspend_watch set fired_at = null where employee_id = s.employee_id;
    perform public.pr_notify('↩️ 정직 취소 · ' || nm || E'\n남은 날 스케줄 원래대로 (재계획으로 이미 다른 사람이 들어간 날은 확인 필요)');
  end if;
  return null;
end $$;
drop trigger if exists pr_suspend_undo on public.pr_warnings;
create trigger pr_suspend_undo after update of status on public.pr_warnings for each row execute function public.pr_suspend_undo_trg();

-- 대상 (사장님 11/30): Lilian · June ("한 번 더 IR → 7일") + 같은 날 "다음 위반 = 징계" 통지 받은 Genifer · Jonathan · Arlyn ("징계 모두한테 적용")
insert into public.pr_suspend_watch (employee_id, since, note)
select id, '2026-11-30 11:30:00+00', '11/30 마지막 기회 통지 뒤 IR → 정직 7일' from public.pr_employees
where name in ('Lilian', 'June', 'Genifer', 'Jonathan', 'Arlyn')
on conflict (employee_id) do nothing;
