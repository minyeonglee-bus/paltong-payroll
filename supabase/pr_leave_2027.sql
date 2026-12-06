-- 휴가 규정 2027 (사장님 2026-12-06 결정 · 2027-01-01부터)
--  1. SIL 연 5일 유급, 남으면 연말 환산 (앱: SIL 관리 카드 → 보너스 12/30)
--  2. 병가 연 5일 무급 · 진단서 · 근태 문제 없음. 6일째부터 일반(무단) 결근  → pr_absence_rules
--  3. 경조사 사촌까지 사망·결혼, 당일 1일만, 무급 · 근태 문제 없음            → pr_absence_rules
--  4. 월차(개근 휴가): 무단결근·지각·조퇴 0인 달 → 다음 달 1일 유급. 이월, 12/31 소멸 → pr_perfect_month / pr_mpv
--  병가·경조사 무급 처리는 앱 급여 계산(excusedUnpaid)에서.

-- 4a. 개근 판정: 2027년부터 조퇴(병가 조퇴 승인 제외)도 개근 깨짐
create or replace function public.pr_perfect_month(p_emp uuid, m date)
returns boolean language plpgsql stable security definer set search_path to 'public' as $$
declare n_fin int; n_bad int;
begin
  select count(*), count(*) filter (where coalesce((p.result->>'lateMinutes')::numeric, 0) > 0 or coalesce((p.result->>'absentDays')::numeric, 0) > 0
                                         or coalesce((p.result->>'late')::numeric, 0) > 0)
    into n_fin, n_bad from public.pr_payrolls p
   where p.employee_id = p_emp and p.period_start in (m, m + 15) and (p.status = 'paid' or p.shared_at is not null);
  if n_bad > 0 or exists (select 1 from public.pr_punches x where x.employee_id = p_emp and x.kind = 'in' and x.status <> 'void' and coalesce(x.dev_min, 0) > 0
                            and (x.punched_at at time zone 'Asia/Manila')::date >= m and (x.punched_at at time zone 'Asia/Manila')::date < (m + interval '1 month')::date) then
    return false;
  end if;
  if m >= date '2027-01-01' and exists (select 1 from public.pr_punches x where x.employee_id = p_emp and x.kind = 'out' and x.status <> 'void' and coalesce(x.dev_min, 0) < 0
                            and not (x.mode = 'sick' and x.status = 'approved')
                            and (x.punched_at at time zone 'Asia/Manila')::date >= m and (x.punched_at at time zone 'Asia/Manila')::date < (m + interval '1 month')::date) then
    return false;
  end if;
  return case when n_fin >= 2 then true else null end;
end $$;

-- 4b. 개근 휴가 목록: 2027-01 이후 지급분은 그해 12/31까지 이월. 승인된 사용일은 먼저 생긴 것부터(FIFO) 차감
create or replace function public.pr_mpv(p_emp uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare td date := (now() at time zone 'Asia/Manila')::date; cur date := date_trunc('month', td)::date; m date := date '2026-10-01';
  c date; ex date; pf boolean; used jsonb; pend int; lft int; out jsonb := '[]'::jsonb; st text;
  y int; ap date[]; pp int; d1 date;
begin
  if coalesce((select (info->>'old_contract')::boolean from public.pr_employees where id = p_emp), false) then return out; end if;
  while m <= cur loop
    c := (m + interval '1 month')::date;
    pf := case when m < cur then public.pr_perfect_month(p_emp, m) else null end;
    if c < date '2027-01-01' then
      ex := (c + interval '1 month - 1 day')::date;
      select coalesce(jsonb_agg(to_char(r.day, 'YYYY-MM-DD') order by r.day), '[]'::jsonb) into used from public.pr_sil_req r
       where r.employee_id = p_emp and r.kind = 'mpv' and r.status = 'approved' and r.day >= c and r.day < (c + interval '1 month')::date;
      select count(*) into pend from public.pr_sil_req r
       where r.employee_id = p_emp and r.kind = 'mpv' and r.status = 'pending' and r.day >= c and r.day < (c + interval '1 month')::date;
      lft := case when pf then greatest(1 - jsonb_array_length(used) - pend, 0) else 0 end;
      st := case when pf is null then case when m = cur then 'counting' else 'waiting' end
                 when not pf then 'none'
                 when jsonb_array_length(used) >= 1 then 'used'
                 when c < cur then 'expired'
                 when pend > 0 then 'pending' else 'available' end;
      if st = 'expired' then lft := 0; end if;
    else
      if y is distinct from extract(year from c)::int then
        y := extract(year from c)::int;
        select coalesce(array_agg(r.day order by r.day), '{}') into ap from public.pr_sil_req r
         where r.employee_id = p_emp and r.kind = 'mpv' and r.status = 'approved' and extract(year from r.day) = y;
        select count(*) into pp from public.pr_sil_req r
         where r.employee_id = p_emp and r.kind = 'mpv' and r.status = 'pending' and extract(year from r.day) = y;
      end if;
      ex := make_date(y, 12, 31); used := '[]'::jsonb; pend := 0;
      if pf then
        select min(x) into d1 from unnest(ap) x where x >= c;
        if d1 is not null then used := jsonb_build_array(to_char(d1, 'YYYY-MM-DD')); ap := array_remove(ap, d1);
        elsif pp > 0 then pend := 1; pp := pp - 1; end if;
      end if;
      lft := case when pf and jsonb_array_length(used) = 0 and pend = 0 and td <= ex then 1 else 0 end;
      st := case when pf is null then case when m = cur then 'counting' else 'waiting' end
                 when not pf then 'none'
                 when jsonb_array_length(used) >= 1 then 'used'
                 when td > ex then 'expired'
                 when pend > 0 then 'pending' else 'available' end;
    end if;
    out := out || jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'perfect', pf, 'credit', to_char(c, 'YYYY-MM'),
      'expires', to_char(ex, 'YYYY-MM-DD'), 'used', used, 'pending', pend, 'left', lft, 'status', st);
    m := c;
  end loop;
  return out;
end $$;

-- 4c. 그 달에 쓸 수 있는 개근 휴가: 2027년부터는 그해 이미 생긴 것(이월 포함) 전부
create or replace function public.pr_mpv_left(p_emp uuid, p_month date)
returns integer language sql stable security definer set search_path to 'public' as $$
  select case when p_month < date '2027-01-01' then
    coalesce((select (x->>'left')::int from jsonb_array_elements(public.pr_mpv(p_emp)) x where x->>'credit' = to_char(p_month, 'YYYY-MM')), 0)
  else
    coalesce((select sum((x->>'left')::int) from jsonb_array_elements(public.pr_mpv(p_emp)) x
               where left(x->>'credit', 4) = to_char(p_month, 'YYYY') and x->>'credit' <= to_char(p_month, 'YYYY-MM')), 0)::int
  end $$;

-- 4d. 휴가 신청: 한 번에 여러 달에 걸친 개근 휴가는 앞 달에 쓴 만큼 빼고 확인 (2027년부터 이월이라 한 묶음)
do $$
declare src text; n1 text;
begin
  src := pg_get_functiondef('public.pr_emp_leave_request(text,text,text,date,date,text)'::regprocedure);
  if position('pr_mpv_left(c.emp_id, mo) - ' in src) > 0 then return; end if;
  n1 := replace(src, 'lft := public.pr_mpv_left(c.emp_id, mo);',
    'lft := public.pr_mpv_left(c.emp_id, mo) - case when mo >= date ''2027-01-01'' then (select count(*) from unnest(days) z where z < mo and extract(year from z) = extract(year from mo)) else 0 end;');
  if n1 = src then raise exception 'pr_emp_leave_request: pattern not found'; end if;
  execute n1;
end $$;

-- 2·3. 결석 승인 규칙 (2027년부터): 병가 연 5일 초과 / 경조사 연속 → 승인해도 무단결근(rejected)
create or replace function public.pr_absence_rules()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare nm text; why text;
begin
  if new.status = 'approved' and new.day >= date '2027-01-01' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    if new.kind = 'sick' and (select count(*) from public.pr_absences a where a.employee_id = new.employee_id and a.kind = 'sick' and a.status = 'approved'
                                and a.id <> new.id and extract(year from a.day) = extract(year from new.day)) >= 5 then
      why := '병가 연 5일 초과 → 무단결근';
    elsif new.kind = 'family' and exists (select 1 from public.pr_absences a where a.employee_id = new.employee_id and a.kind = 'family' and a.status = 'approved'
                                            and a.id <> new.id and a.day in (new.day - 1, new.day + 1)) then
      why := '경조사는 당일 1일만 → 무단결근';
    end if;
    if why is not null then
      new.status := 'rejected';
      new.decided_note := left(why || coalesce(' · ' || new.decided_note, ''), 200);
      nm := (select name from public.pr_employees where id = new.employee_id);
      perform public.pr_notify('⚠️ 결석 승인 안 됨 · ' || nm || ' · ' || public.pr_md(new.day) || E'\n' || why);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists pr_absence_rules on public.pr_absences;
create trigger pr_absence_rules before insert or update on public.pr_absences for each row execute function public.pr_absence_rules();

-- 승인 결과를 돌려줌 (규칙 때문에 rejected 되면 앱이 알려줌)
create or replace function public.pr_absence_decide(p_id uuid, p_ok boolean, p_note text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare st text; k text;
begin
  if not public.is_owner() then raise exception 'not allowed'; end if;
  update public.pr_absences set status = case when p_ok then 'approved' else 'rejected' end, decided_at = now(), decided_note = nullif(left(trim(coalesce(p_note, '')), 200), '')
   where id = p_id and status in ('pending', 'approved', 'rejected', 'noted') and (p_ok = false or jsonb_array_length(proof) > 0)
   returning status, kind into st, k;
  if not found then return jsonb_build_object('ok', false, 'err', 'noData'); end if;
  return jsonb_build_object('ok', true, 'status', st, 'why', case when p_ok and st = 'rejected' then case k when 'sick' then 'sick_cap' else 'family_1day' end end);
end $$;
