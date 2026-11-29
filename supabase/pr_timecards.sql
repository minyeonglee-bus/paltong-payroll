-- 타임카드 사진 올리기 → Claude 확인 → 자동 확정·직원 공개 (사장님 2026-11-30 04:55 · 04:58)
--  • 사장님이 지급 예정 탭 "🗂 타임카드"에서 직원별 사진을 올림 (기간 = 급여 period_start: 16일 = 15–29일 근무 · 1일 = 전달 말일(30/31)–14일 근무)
--    → status 'uploaded' + 그때 앱이 계산할 근무일(app_days: 날짜·시프트·앱 출퇴근)을 같이 저장
--  • 예약 작업(Claude)이 'uploaded'를 읽어 사진과 app_days를 대조 → 'ok' 또는 'mismatch'(check_note에 다른 날) + 사장님 푸시
--  • 'ok'인 직원만 앱이 자동 확정(저장 + shared_at) → 직원 푸시 + 앱 열면 "확인했어요" 창
--  • 사진은 JPEG data URL (경고·결석 증빙과 같은 방식), 한 사람·한 기간 최대 4장

create table if not exists public.pr_timecards (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.pr_employees(id) on delete cascade,
  period_start date not null,
  photos jsonb not null default '[]'::jsonb,
  app_days jsonb not null default '[]'::jsonb,
  status text not null default 'uploaded' check (status in ('uploaded', 'ok', 'mismatch')),
  check_note text,
  checked_at timestamptz,
  uploaded_at timestamptz not null default now(),
  unique (employee_id, period_start)
);
alter table public.pr_timecards enable row level security;
drop policy if exists pr_timecards_owner on public.pr_timecards;
create policy pr_timecards_owner on public.pr_timecards for all using (public.is_owner()) with check (public.is_owner());

-- photos: 1–4 JPEG/PNG data URLs, each under ~1.2 MB
create or replace function public.pr_timecard_ok(p jsonb) returns boolean language sql immutable as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) between 1 and 4
    and not exists (select 1 from jsonb_array_elements(p) x where jsonb_typeof(x) <> 'string' or x #>> '{}' !~ '^data:image/(jpeg|png|webp);base64,' or length(x #>> '{}') > 1200000);
$$;
alter table public.pr_timecards drop constraint if exists pr_timecards_photos_ok;
alter table public.pr_timecards add constraint pr_timecards_photos_ok check (public.pr_timecard_ok(photos));

-- new photos → back to 'uploaded' (Claude checks again)
create or replace function public.pr_timecard_reset() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.photos is distinct from old.photos then
    new.status := 'uploaded'; new.check_note := null; new.checked_at := null; new.uploaded_at := now();
  end if;
  return new;
end $$;
drop trigger if exists pr_timecard_reset on public.pr_timecards;
create trigger pr_timecard_reset before update on public.pr_timecards for each row execute function public.pr_timecard_reset();

-- staff: own time-card photos of a payroll that is final (shared) or paid
create or replace function public.pr_emp_timecards(p_no text, p_pin text, p_start date)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c record; p jsonb;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  if not exists (select 1 from public.pr_payrolls where employee_id = c.emp_id and period_start = p_start and (shared_at is not null or status = 'paid')) then
    return jsonb_build_object('ok', true, 'photos', '[]'::jsonb); end if;
  select photos into p from public.pr_timecards where employee_id = c.emp_id and period_start = p_start;
  return jsonb_build_object('ok', true, 'photos', coalesce(p, '[]'::jsonb));
end $$;
revoke all on function public.pr_emp_timecards(text, text, date) from public;
grant execute on function public.pr_emp_timecards(text, text, date) to anon, authenticated;

-- payroll shared with the employee → push to their phone
create or replace function public.pr_payroll_shared_push() returns trigger
language plpgsql security definer set search_path to 'public', 'extensions' as $$
begin
  if new.shared_at is not null and (tg_op = 'INSERT' or old.shared_at is null) and new.status <> 'paid' then
    begin
      perform public.pr_notify_emp(new.employee_id, '💰 Your payslip ' || to_char(new.period_start, 'MM/DD') || ' is final. Open the Payroll app, check it and press "I checked it". / 급여명세서가 확정됐어요 — 앱에서 확인해 주세요.');
    exception when others then null; end;
  end if;
  return new;
end $$;
drop trigger if exists pr_payroll_shared_push on public.pr_payrolls;
create trigger pr_payroll_shared_push after update of shared_at on public.pr_payrolls for each row execute function public.pr_payroll_shared_push();
drop trigger if exists pr_payroll_shared_push_ins on public.pr_payrolls;
create trigger pr_payroll_shared_push_ins after insert on public.pr_payrolls for each row when (new.shared_at is not null) execute function public.pr_payroll_shared_push();
