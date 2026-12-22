-- 2027 휴가 규정 보강 (사장님 2026-12-22)
--  · 병가 진단서에는 "00부터 00까지 (ㅇ일)" 기간 문구가 꼭 있어야 함 → 2027-01-01 이후 병가는 그 기간을 같이 넣어야 증빙으로 접수
--    (결석한 날이 그 기간 안에 있어야 함). 기간 문구 없는 진단서 = 증빙 없음 → 7일 보류 → 무단결근
--  · 직원 앱에 올해 승인된 병가 일수(sick_used) → 남은 병가 5일 중 며칠인지 표시
--  · 12/26 오전 10시: 미사용 SIL 연말 환산 버튼 누르라고 사장님 알림 (매년)
alter table public.pr_absences add column if not exists cert_from date, add column if not exists cert_to date;

do $$
declare src text; n text; procedure_old regprocedure := to_regprocedure('public.pr_emp_absence(text,text,date,text,text,jsonb)');
begin
  if procedure_old is null then return; end if;
  src := pg_get_functiondef(procedure_old);
  n := replace(src, 'p_note text, p_proof jsonb)', 'p_note text, p_proof jsonb, p_cert_from date DEFAULT NULL, p_cert_to date DEFAULT NULL)');
  if n = src then raise exception 'header not found'; end if; src := n;
  n := replace(src, 'select * into cur from public.pr_absences where employee_id = c.emp_id and day = p_day;',
    'if has_proof and p_kind = ''sick'' and p_day >= date ''2027-01-01'' then
    if p_cert_from is null or p_cert_to is null or p_cert_to < p_cert_from or p_cert_to - p_cert_from > 180 then return jsonb_build_object(''ok'', false, ''err'', ''need_cert''); end if;
    if p_day < p_cert_from or p_day > p_cert_to then return jsonb_build_object(''ok'', false, ''err'', ''cert_day''); end if;
  end if;
  select * into cur from public.pr_absences where employee_id = c.emp_id and day = p_day;');
  if n = src then raise exception 'cur not found'; end if; src := n;
  n := replace(src, 'kind, note, proof, proof_at, status)', 'kind, note, proof, proof_at, status, cert_from, cert_to)');
  if n = src then raise exception 'cols not found'; end if; src := n;
  n := replace(src, 'case when has_proof then now() end, st)', 'case when has_proof then now() end, st, case when has_proof and p_kind = ''sick'' then p_cert_from end, case when has_proof and p_kind = ''sick'' then p_cert_to end)');
  if n = src then raise exception 'vals not found'; end if; src := n;
  n := replace(src, 'proof_at = excluded.proof_at, status', 'proof_at = excluded.proof_at, cert_from = excluded.cert_from, cert_to = excluded.cert_to, status');
  if n = src then raise exception 'upd not found'; end if; src := n;
  execute src;
  drop function public.pr_emp_absence(text,text,date,text,text,jsonb);
end $$;
revoke all on function public.pr_emp_absence(text,text,date,text,text,jsonb,date,date) from public;
grant execute on function public.pr_emp_absence(text,text,date,text,text,jsonb,date,date) to anon, authenticated;

create or replace function public.pr_emp_absences(p_no text, p_pin text)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare c record; td date := (now() at time zone 'Asia/Manila')::date;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  return jsonb_build_object('ok', true,
    'sick_used', (select count(*) from public.pr_absences where employee_id = c.emp_id and kind = 'sick' and status = 'approved' and extract(year from day) = extract(year from td)),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'day', day, 'plan_shift', plan_shift, 'kind', kind, 'note', note,
      'proof_n', jsonb_array_length(proof), 'proof_at', proof_at, 'status', status, 'decided_at', decided_at, 'decided_note', decided_note, 'created_at', created_at,
      'proof_open_until', proof_open_until, 'cert_from', cert_from, 'cert_to', cert_to) order by day desc)
    from public.pr_absences where employee_id = c.emp_id and day >= td - 60 and status <> 'void'), '[]'::jsonb));
end $$;

select cron.schedule('pr-sil-cash-remind', '0 2 26 12 *', $c$
  select public.pr_notify('💵 연말 SIL 환산 · 올해 못 쓴 SIL을 일당으로 지급할 때예요' || E'\n' || '👉 급여 앱 → 유급휴가(SIL) → 💵 미사용 SIL 연말 환산 지급')
  where extract(year from now() at time zone 'Asia/Manila') >= 2027 $c$);
