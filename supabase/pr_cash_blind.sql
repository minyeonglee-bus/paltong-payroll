-- 캐시북: 장부 금액 가리고 세기 · 교대자 장수 비교 · 거스름돈 부족 → 바꾼 직원 확인 (사장님 2026-11-30 23:30)
-- 1) cb_count_try: 직원이 센 현금을 서버가 장부와 비교 (금액은 안 알려 줌). 2번 틀리면 사장님 푸시 + 그때부터 차이 공개.
-- 2) 체크포인트 저장 때 근무자 임시저장 장수와 교대자 장수를 지폐별로 비교 → 크게 다르면 사장님 푸시.
-- 3) 거스름돈 부족: 바꿔 준 직원을 고르면 그 직원에게 "얼마 바꿨나요?" 푸시 + 급여 앱 팝업. 뒤로 가면 IR.

-- ₱100 이하 지폐·동전 합계
create or replace function public.cb_small_change(p jsonb)
returns numeric language sql immutable as $$
  select coalesce(sum(k::numeric * coalesce((p->'counts'->>k)::numeric, 0)), 0)
  from unnest(array['100','50','20','10','5','1']) k
$$;
create or replace function public.cb_denom_txt(p jsonb)
returns text language sql immutable as $$
  select coalesce(string_agg('₱' || k || '×' || (p->'counts'->>k), ' · ' order by k::int desc), '-')
  from unnest(array['1000','500','200','100','50','20','10','5','1']) k
  where coalesce((p->'counts'->>k)::int, 0) > 0
$$;

-- 1) 세기 시도 기록 ------------------------------------------------------------
create table if not exists public.cash_count_tries (
  id uuid primary key default gen_random_uuid(),
  biz_date date not null, stage text not null, staff_name text, user_id uuid,
  counted numeric, expected numeric, denoms jsonb, ok boolean not null,
  created_at timestamptz not null default now());
alter table public.cash_count_tries enable row level security;
drop policy if exists cct_owner on public.cash_count_tries;
create policy cct_owner on public.cash_count_tries for select using (public.is_owner());

create or replace function public.cb_count_try(p_date date, p_stage text, p_counted numeric, p_denoms jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me text; bk numeric; v_ok boolean; fails int; prev public.cash_count_tries;
begin
  if not public.is_staff() then raise exception 'NO_PERMISSION'; end if;
  if p_stage not in ('mid', 'final') then raise exception 'BAD_STAGE'; end if;
  if p_counted is null then raise exception '센 현금을 입력하세요 / Enter the counted cash'; end if;
  select name into me from public.staff where user_id = auth.uid();
  bk := public.peso_down(public.book_at(p_date, 'CASH', now()));
  v_ok := abs(p_counted - bk) < 0.01;
  insert into public.cash_count_tries (biz_date, stage, staff_name, user_id, counted, expected, denoms, ok)
  values (p_date, p_stage, me, auth.uid(), p_counted, bk, p_denoms, v_ok);
  if v_ok then
    update public.cash_exchanges set after_denoms = p_denoms
     where id = (select id from public.cash_exchanges where biz_date = p_date and stage = p_stage and counter_user = auth.uid() and after_denoms is null order by asked_at desc limit 1);
    return jsonb_build_object('ok', true);
  end if;
  select count(*) into fails from public.cash_count_tries where biz_date = p_date and stage = p_stage and user_id = auth.uid() and not cash_count_tries.ok;
  if fails = 2 then
    select * into prev from public.cash_count_tries where biz_date = p_date and stage = p_stage and user_id = auth.uid() and not cash_count_tries.ok order by created_at limit 1;
    perform public.pr_notify('🔢 현금 세기 2번 틀림 · ' || coalesce(me, '') || ' · ' || to_char(p_date, 'MM/DD') || ' ' || case when p_stage = 'mid' then '중간마감' else '마감' end
      || E'\n장부 ₱' || to_char(bk, 'FM999,999,990')
      || E'\n1번 ₱' || to_char(prev.counted, 'FM999,999,990') || ' (' || public.cb_denom_txt(prev.denoms) || ')'
      || E'\n2번 ₱' || to_char(p_counted, 'FM999,999,990') || ' (' || public.cb_denom_txt(p_denoms) || ')');
  end if;
  -- 2번 틀린 뒤에는 차이를 보여 줘요 (교대 차이 넘기기 등 원래 흐름)
  return jsonb_build_object('ok', false, 'fails', fails, 'diff', case when fails >= 2 then round(p_counted - bk, 2) end);
end $$;
revoke all on function public.cb_count_try(date, text, numeric, jsonb) from public;
grant execute on function public.cb_count_try(date, text, numeric, jsonb) to authenticated;

-- 세이빙박스 확인: 틀려도 장부 금액을 알려 주지 않음
create or replace function public.cb_box_check(p_counted numeric, p_denoms jsonb DEFAULT NULL::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me text; bk numeric; upto date; r public.box_checks;
begin
  if not (public.is_owner() or public.has_perm('box_check')) then raise exception 'NO_PERMISSION: 세이빙박스 확인 권한이 없어요 / No permission'; end if;
  if p_counted is null then raise exception '박스를 세어서 입력하세요 / Count the saving box'; end if;
  select name into me from public.staff where user_id = auth.uid();
  bk := public.peso_down(public.book_at(public.cb_today(), 'SAVINGBOX', now()));
  if abs(p_counted - bk) >= 0.01 then
    perform public.pr_notify('⚠️ 세이빙박스 확인 — 안 맞음 · ' || coalesce(me, '') || E'\n센 금액 ₱' || to_char(p_counted, 'FM999,999,990') || ' / 장부 ₱' || to_char(bk, 'FM999,999,990')
      || ' (' || case when p_counted < bk then '부족 ' else '초과 ' end || '₱' || to_char(abs(p_counted - bk), 'FM999,999,990') || ')'
      || E'\n' || public.cb_denom_txt(p_denoms));
    if public.is_owner() then
      raise exception '장부와 달라요 (장부 ₱%) / Does not match the book', to_char(bk, 'FM999,999,990');
    end if;
    raise exception '장부와 안 맞아요 — 다시 세 보고, 그래도 다르면 관리자에게 알리세요 / Does not match — count again, then tell the owner';
  end if;
  select max(biz_date) into upto from public.checkpoints where stage = 'final' and biz_date <= public.cb_today();
  insert into public.box_checks (checked_by, user_id, upto_date, book, counted, denoms) values (me, auth.uid(), upto, bk, p_counted, p_denoms) returning * into r;
  perform public.pr_notify('🏦 세이빙박스 확인 ✓ · ' || coalesce(me, '') || E'\n₱' || to_char(bk, 'FM999,999,990') || ' 일치 · ' || coalesce(to_char(upto, 'MM/DD'), '-') || '까지 잠금 (관리자만 수정)');
  return to_jsonb(r);
end $$;

-- 2) 근무자 임시저장 장수 vs 교대자 장수 ------------------------------------------
create or replace function public.cb_denom_compare() returns trigger
language plpgsql security definer set search_path = public as $$
declare d public.close_drafts; a jsonb; b jsonb; k text; moved numeric := 0; churn numeric; lines text := ''; ca int; cb int;
begin
  if new.denoms is null then return new; end if;
  select * into d from public.close_drafts where biz_date = new.biz_date and stage = new.stage;
  if not found or d.data is null or d.worker is null or d.data->'denoms'->'counts' is null then return new; end if;
  if lower(trim(d.worker)) = lower(trim(coalesce(new.staff_name, ''))) then return new; end if;
  a := d.data->'denoms'; b := new.denoms;
  foreach k in array array['1000','500','200','100','50','20','10','5','1'] loop
    ca := coalesce((a->'counts'->>k)::int, 0); cb := coalesce((b->'counts'->>k)::int, 0);
    if ca <> cb then
      moved := moved + abs(ca - cb) * k::numeric;
      lines := lines || ' · ₱' || k || ' ' || ca || '→' || cb;
    end if;
  end loop;
  -- 그 사이에 들어온 현금 기록만큼은 장수가 바뀔 수 있어요 (마감 이동·교대 조정 제외)
  select coalesce(sum(abs(e.amount)), 0) into churn from public.entries e
   where e.biz_date = new.biz_date and e.created_at > coalesce(d.worker_at, d.updated_at) and e.kind <> 'savingbox' and coalesce(e.ref, '') <> 'handover'
     and ('CASH' in (coalesce(e.account, ''), coalesce(e.from_acct, ''), coalesce(e.to_acct, '')));
  if moved > 2 * churn + 2000 then
    perform public.pr_notify('⚠️ 장수 불일치 · ' || to_char(new.biz_date, 'MM/DD') || ' ' || case when new.stage = 'mid' then '중간마감' else '마감' end
      || E'\n근무자 ' || d.worker || ' 임시저장 ₱' || to_char(coalesce((d.data->>'counted')::numeric, 0), 'FM999,999,990')
      || ' → 교대자 ' || coalesce(new.staff_name, '') || ' ₱' || to_char(coalesce(new.counted, 0), 'FM999,999,990')
      || E'\n' || substr(lines, 4)
      || E'\n그 사이 현금 기록 ₱' || to_char(churn, 'FM999,999,990') || ' — 근무자가 실제로 안 셌을 수 있어요');
  end if;
  return new;
end $$;
drop trigger if exists cb_denom_compare on public.checkpoints;
create trigger cb_denom_compare after insert on public.checkpoints for each row execute function public.cb_denom_compare();

-- 3) 거스름돈 부족 → 바꿔 준 직원 확인 ----------------------------------------------
create table if not exists public.cash_exchanges (
  id uuid primary key default gen_random_uuid(),
  biz_date date not null, stage text not null,
  counter text, counter_user uuid, exchanger uuid references public.pr_employees(id),
  before_denoms jsonb, after_denoms jsonb,
  answer numeric, answer_none boolean, status text not null default 'asked',   -- asked · answered · none
  asked_at timestamptz not null default now(), answered_at timestamptz);
alter table public.cash_exchanges enable row level security;
drop policy if exists cx_owner on public.cash_exchanges;
create policy cx_owner on public.cash_exchanges for select using (public.is_owner());

-- 캐시북 직원이 고를 직원 목록 (본인 제외)
create or replace function public.cb_emp_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me text;
begin
  if not public.is_staff() then raise exception 'NO_PERMISSION'; end if;
  select name into me from public.staff where user_id = auth.uid();
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'position', position) order by name)
    from public.pr_employees where active and lower(split_part(trim(name), ' ', 1)) <> lower(split_part(trim(coalesce(me, '')), ' ', 1))), '[]'::jsonb);
end $$;
revoke all on function public.cb_emp_list() from public;
grant execute on function public.cb_emp_list() to authenticated;

create or replace function public.cb_change_ask(p_date date, p_stage text, p_exchanger uuid, p_denoms jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me text; ex public.pr_employees; r public.cash_exchanges;
begin
  if not public.is_staff() then raise exception 'NO_PERMISSION'; end if;
  select name into me from public.staff where user_id = auth.uid();
  select * into ex from public.pr_employees where id = p_exchanger and active;
  if ex.id is null then raise exception '직원을 고르세요 / Pick the employee'; end if;
  insert into public.cash_exchanges (biz_date, stage, counter, counter_user, exchanger, before_denoms)
  values (p_date, coalesce(p_stage, 'mid'), me, auth.uid(), ex.id, p_denoms) returning * into r;
  perform public.pr_notify_emp(ex.id, '💱 ' || coalesce(me, 'Staff') || ' says you just gave change for the cash drawer. How much did you change? Open the Paltong payroll app to answer.');
  perform public.pr_notify('💱 잔돈 교환 · ' || coalesce(me, '') || ' → ' || ex.name || ' 에게 바꿈 (' || to_char(p_date, 'MM/DD') || E')\n바꾸기 전 ' || public.cb_denom_txt(p_denoms)
    || E'\n' || ex.name || '에게 얼마 바꿨는지 물어봤어요');
  return to_jsonb(r);
end $$;
revoke all on function public.cb_change_ask(date, text, uuid, jsonb) from public;
grant execute on function public.cb_change_ask(date, text, uuid, jsonb) to authenticated;

-- 거스름돈 부족 창을 뒤로 가기 → 거짓 입력 시도 IR (장부오류 IR 규칙대로 hold n/3)
create or replace function public.cb_change_skip(p_date date, p_stage text, p_denoms jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me text; emp uuid; emp_n int; w uuid; n int;
begin
  if not public.is_staff() then raise exception 'NO_PERMISSION'; end if;
  if public.is_owner() then return jsonb_build_object('ok', true, 'skip', 'owner'); end if;
  select name into me from public.staff where user_id = auth.uid();
  select count(*) into emp_n from public.pr_employees where active and lower(split_part(trim(name), ' ', 1)) = lower(split_part(trim(coalesce(me, '')), ' ', 1));
  if emp_n = 1 then select id into emp from public.pr_employees where active and lower(split_part(trim(name), ' ', 1)) = lower(split_part(trim(me), ' ', 1)); end if;
  if emp is null then
    perform public.pr_notify('⚠️ 거스름돈 부족 창 뒤로 가기 · ' || coalesce(me, '') || ' — 급여 앱 직원을 못 찾아서 IR 못 보냄');
    return jsonb_build_object('ok', false, 'err', 'no_emp');
  end if;
  -- 같은 날·같은 마감에 이미 보냈으면 또 안 보냄
  select id into w from public.pr_warnings where employee_id = emp and kind = 'ir' and day = p_date and status = 'active' and detail like 'Tried to skip the change check%' limit 1;
  if w is not null then return jsonb_build_object('ok', true, 'ir', w, 'again', true); end if;
  insert into public.pr_warnings (employee_id, day, cat, kind, counted, detail)
  values (emp, p_date, 'cashbook', 'ir', false,
    'Tried to skip the change check — ' || to_char(p_date, 'Mon DD') || ' ' || case when p_stage = 'final' then 'close' else 'mid-close' end || ' count.' || E'\n'
    || 'Your count had almost no change (₱100 and below: ₱' || to_char(public.cb_small_change(p_denoms), 'FM999,990') || '): ' || public.cb_denom_txt(p_denoms) || '.' || E'\n'
    || 'The app asked you to get change and pick the employee who gave it, but you went back instead.' || E'\n\n'
    || 'Please write: (1) why you tried to save this count — did you really count each bill and coin? (2) why you did not get change and pick who gave it, (3) what you will do from now on.')
  returning id into w;
  select count(*) into n from public.pr_warnings where employee_id = emp and kind = 'ir' and cat = 'cashbook' and status = 'active' and day >= date '2026-09-01';
  insert into public.pr_warn_auto (src, employee_id, decision, warning_id, note, decided_at)
  values ('ir:' || w, emp, 'hold', null, '장부오류 IR (거스름돈 확인 뒤로 가기) ' || n || '/3', now()) on conflict do nothing;
  perform public.pr_notify('📝 IR 자동 발행 · ' || coalesce(me, '') || ' — 거스름돈 부족 창에서 뒤로 가기 (' || to_char(p_date, 'MM/DD') || E')\n' || public.cb_denom_txt(p_denoms));
  return jsonb_build_object('ok', true, 'ir', w);
end $$;
revoke all on function public.cb_change_skip(date, text, jsonb) from public;
grant execute on function public.cb_change_skip(date, text, jsonb) to authenticated;

-- 급여 앱: 바꿔 준 직원이 답하기
create or replace function public.pr_emp_exchanges(p_no text, p_pin text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c record;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'biz_date', biz_date, 'stage', stage, 'counter', counter, 'asked_at', asked_at) order by asked_at)
    from public.cash_exchanges where exchanger = c.emp_id and status = 'asked' and asked_at > now() - interval '3 days'), '[]'::jsonb));
end $$;
revoke all on function public.pr_emp_exchanges(text, text) from public;
grant execute on function public.pr_emp_exchanges(text, text) to anon, authenticated;

create or replace function public.pr_emp_exchange_answer(p_no text, p_pin text, p_id uuid, p_amount numeric, p_none boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c record; r public.cash_exchanges; nm text; moved numeric;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  select * into r from public.cash_exchanges where id = p_id and exchanger = c.emp_id and status = 'asked' for update;
  if r.id is null then return jsonb_build_object('ok', false, 'err', 'noData'); end if;
  if not coalesce(p_none, false) and not (p_amount > 0) then return jsonb_build_object('ok', false, 'err', 'need_amount'); end if;
  update public.cash_exchanges set status = case when p_none then 'none' else 'answered' end, answer = case when p_none then null else p_amount end,
    answer_none = coalesce(p_none, false), answered_at = now() where id = r.id;
  select name into nm from public.pr_employees where id = c.emp_id;
  if r.after_denoms is not null then moved := public.cb_small_change(r.after_denoms) - public.cb_small_change(r.before_denoms); end if;
  perform public.pr_notify(case when p_none then '⚠️ 잔돈 교환 — 바꿔 준 적 없음 · ' || nm || E'\n' || coalesce(r.counter, '') || '이(가) ' || nm || '에게 바꿨다고 했어요 (' || to_char(r.biz_date, 'MM/DD') || ')'
    else '💱 잔돈 교환 확인 · ' || nm || ' ₱' || to_char(p_amount, 'FM999,999,990') || ' 바꿔 줌 (요청 ' || coalesce(r.counter, '') || ', ' || to_char(r.biz_date, 'MM/DD') || ')' end
    || case when moved is not null then E'\n서랍 ₱100 이하 잔돈 변화 ' || case when moved >= 0 then '+' else '−' end || '₱' || to_char(abs(moved), 'FM999,999,990') else '' end);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.pr_emp_exchange_answer(text, text, uuid, numeric, boolean) from public;
grant execute on function public.pr_emp_exchange_answer(text, text, uuid, numeric, boolean) to anon, authenticated;
