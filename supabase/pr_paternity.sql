-- 🍼 남편 출산휴가 (RA 8187) — 병가처럼 앱에서 신청·증빙·승인 (사장님 2026-12-27)
--  • 결혼한 남자 직원, 함께 사는 아내의 출산(유산 포함) 4번째까지, 근무일 기준 유급 7일
--  • 직원: 첫날~마지막날 + 사진(혼인증명서·출산 증빙) → pending → 사장님 한 번 승인으로 전체 날짜 처리
--      사진 없이도 먼저 신청 가능(noted) → 나중에 사진을 올리면 pending
--  • 승인 = 'excused'(유급 1일), 승인 전·반려 = 그냥 휴무(무단결근 아님)
--  • 한 신청 = 같은 grp. 사진은 첫날 행에만 저장 (용량 절약)
alter table public.pr_absences add column if not exists grp uuid;
alter table public.pr_absences drop constraint if exists pr_absences_kind_check;
alter table public.pr_absences add constraint pr_absences_kind_check check (kind in ('sick', 'family', 'personal', 'paternity'));

create or replace function public.pr_emp_paternity(p_no text, p_pin text, p_from date, p_to date, p_note text, p_proof jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare c record; td date := (now() at time zone 'Asia/Manila')::date; has_proof boolean; g uuid; days date[]; st text; nm text; lead uuid;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  if c.must_change then return jsonb_build_object('ok', false, 'err', 'must_change'); end if;
  if not exists (select 1 from public.pr_signatures where employee_id = c.emp_id) then return jsonb_build_object('ok', false, 'err', 'need_sig'); end if;
  has_proof := p_proof is not null and jsonb_typeof(p_proof) = 'array' and jsonb_array_length(p_proof) > 0;
  if has_proof and not public.pr_abs_proof_ok(p_proof) then return jsonb_build_object('ok', false, 'err', 'bad_proof'); end if;
  perform pg_advisory_xact_lock(hashtext('pr_pat_' || c.emp_id::text));
  nm := (select name from public.pr_employees where id = c.emp_id);
  -- 이미 신청한 건이 있으면 증빙만 추가
  select grp into g from public.pr_absences where employee_id = c.emp_id and kind = 'paternity' and grp is not null
     and status in ('noted', 'pending', 'rejected') and day >= td - 60 order by day desc limit 1;
  if g is not null then
    if not has_proof then return jsonb_build_object('ok', false, 'err', 'pat_exists'); end if;
    select id into lead from public.pr_absences where grp = g order by day limit 1;
    update public.pr_absences set proof = p_proof where id = lead;
    update public.pr_absences set status = 'pending', proof_at = now(), decided_at = null, decided_note = null where grp = g;
    select array_agg(day order by day) into days from public.pr_absences where grp = g;
    st := 'pending';
  else
    if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 13 or p_from < td - 7 or p_from > td + 60 then
      return jsonb_build_object('ok', false, 'err', 'pat_range'); end if;
    select array_agg(x::date order by x) into days from generate_series(p_from, p_to, interval '1 day') x
     where coalesce(public.pr_plan_day(c.emp_id, x::date), '') not in ('off', 'sil')
       and not exists (select 1 from public.pr_absences a where a.employee_id = c.emp_id and a.day = x::date)
       and not exists (select 1 from public.pr_punches q where q.employee_id = c.emp_id and q.kind = 'in' and q.status <> 'void'
                         and (q.punched_at at time zone 'Asia/Manila')::date = x::date);
    if days is null then return jsonb_build_object('ok', false, 'err', 'abs_noshift'); end if;
    if cardinality(days) > 7 then return jsonb_build_object('ok', false, 'err', 'pat_max', 'n', cardinality(days)); end if;
    g := gen_random_uuid(); st := case when has_proof then 'pending' else 'noted' end;
    insert into public.pr_absences (employee_id, day, plan_shift, kind, note, proof, proof_at, status, grp)
    select c.emp_id, d, public.pr_plan_day(c.emp_id, d), 'paternity', nullif(left(trim(coalesce(p_note, '')), 200), ''),
           case when d = days[1] and has_proof then p_proof else '[]'::jsonb end, case when has_proof then now() end, st, g
      from unnest(days) d;
  end if;
  perform public.pr_notify('🍼 출산휴가 · ' || nm || E'\n' || public.pr_md(days[1]) || ' ~ ' || public.pr_md(days[cardinality(days)]) || ' (근무일 ' || cardinality(days) || '일)'
    || case when st = 'pending' then ' · 증빙 ' || jsonb_array_length(p_proof) || E'장 → 승인 필요\n👉 급여 앱 → 지급 예정 → 결석 확인' else E' · 증빙 아직 없음\n스케줄 확인이 필요해요' end);
  return jsonb_build_object('ok', true, 'status', st, 'n', cardinality(days));
end $$;
revoke all on function public.pr_emp_paternity(text, text, date, date, text, jsonb) from public;
grant execute on function public.pr_emp_paternity(text, text, date, date, text, jsonb) to anon, authenticated, service_role;

-- 승인·반려: 출산휴가는 신청 전체를 한 번에. 승인하면 스케줄도 휴무로 (이미 휴무면 그대로)
create or replace function public.pr_absence_decide(p_id uuid, p_ok boolean, p_note text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare st text; k text; g uuid; e uuid; n int; late boolean; nt text := nullif(left(trim(coalesce(p_note, '')), 200), '');
begin
  if not public.is_owner() then raise exception 'not allowed'; end if;
  select kind, grp, employee_id into k, g, e from public.pr_absences where id = p_id;
  if k = 'paternity' and g is not null then
    if p_ok and not exists (select 1 from public.pr_absences where grp = g and jsonb_array_length(proof) > 0) then return jsonb_build_object('ok', false, 'err', 'noData'); end if;
    update public.pr_absences set status = case when p_ok then 'approved' else 'rejected' end, decided_at = now(), decided_note = nt where grp = g and status <> 'void';
    get diagnostics n = row_count;
    if p_ok then
      insert into public.pr_sil_req (employee_id, day, reason, kind, grp, status, decided_at, note, replanned_at)
      select e, a.day, 'Paternity leave', 'off', g, 'approved', now(), '출산휴가 승인', now() from public.pr_absences a
       where a.grp = g and not exists (select 1 from public.pr_sil_req r where r.employee_id = e and r.day = a.day and r.status = 'approved');
      insert into public.pr_plan (day, employee_id, shift) select a.day, e, 'off' from public.pr_absences a where a.grp = g
      on conflict (day, employee_id) do update set shift = 'off', updated_at = now() where public.pr_plan.shift is distinct from 'off';
    end if;
    late := exists (select 1 from public.pr_absences a join public.pr_payrolls p on p.employee_id = e and a.day between p.period_start and p.period_end
                     where a.grp = g and (p.status = 'paid' or p.shared_at is not null));
    return jsonb_build_object('ok', true, 'status', case when p_ok then 'approved' else 'rejected' end, 'n', n, 'late', late);
  end if;
  update public.pr_absences set status = case when p_ok then 'approved' else 'rejected' end, decided_at = now(), decided_note = nt
   where id = p_id and status in ('pending', 'approved', 'rejected', 'noted') and (p_ok = false or jsonb_array_length(proof) > 0)
   returning status, kind into st, k;
  if not found then return jsonb_build_object('ok', false, 'err', 'noData'); end if;
  return jsonb_build_object('ok', true, 'status', st, 'why', case when p_ok and st = 'rejected' then case k when 'sick' then 'sick_cap' else 'family_1day' end end);
end $$;

-- 날짜마다 알림이 가지 않게(신청 1건 = 알림 1번) · 승인 대기 수도 신청 기준 · 직원 목록에 grp
do $do$ declare d text; n text;
begin
  d := pg_get_functiondef('public.pr_absence_notify()'::regprocedure);
  if position('paternity' in d) = 0 then
    n := replace(d, $a$  if tg_op = 'UPDATE' and$a$, $a$  if new.kind = 'paternity' then return null; end if;   -- pr_paternity.sql sends one push per request
  if tg_op = 'UPDATE' and$a$);
    if n = d then raise exception 'notify patch'; end if; execute n;
  end if;
  d := pg_get_functiondef('public.pr_pending_raw()'::regprocedure);
  if position('coalesce(grp, id)' in d) = 0 then
    n := replace(d, $a$(select count(*) from public.pr_absences where status = 'pending')$a$, $a$(select count(distinct coalesce(grp, id)) from public.pr_absences where status = 'pending')$a$);
    if n = d then raise exception 'pending patch'; end if; execute n;
  end if;
  d := pg_get_functiondef('public.pr_emp_absences(text,text)'::regprocedure);
  if position('''grp''' in d) = 0 then
    n := replace(d, $a$'cert_from', cert_from,$a$, $a$'grp', grp, 'cert_from', cert_from,$a$);
    if n = d then raise exception 'absences patch'; end if; execute n;
  end if;
  -- 출산휴가 날짜는 결석 취소로 하루씩 지울 수 없음 (관리자에게 문의)
  d := pg_get_functiondef('public.pr_emp_absence_cancel(text,text,uuid)'::regprocedure);
  if position('paternity' in d) = 0 then
    n := replace(d, $a$and status in ('noted', 'pending')$a$, $a$and status in ('noted', 'pending') and kind <> 'paternity'$a$);
    if n = d then raise exception 'cancel patch'; end if; execute n;
  end if;
  -- 결석 알리기로 출산휴가 날짜를 덮어쓰지 않게
  d := pg_get_functiondef('public.pr_emp_absence(text,text,date,text,text,jsonb,date,date)'::regprocedure);
  if position('paternity' in d) = 0 then
    n := replace(d, $a$  opened := cur.id is not null$a$, $a$  if cur.kind = 'paternity' then return jsonb_build_object('ok', false, 'err', 'abs_decided'); end if;
  opened := cur.id is not null$a$);
    if n = d then raise exception 'absence patch'; end if; execute n;
  end if;
end $do$;
