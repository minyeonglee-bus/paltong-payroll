-- 직원이 직접 타임카드 사진 올리기 (사장님 2026-12-01: "직원들이 알아서 업로드 > 확인하고 자동 업데이트 후 확정")
--  • 직원: 급여 탭 "🗂 타임카드 올리기" → pr_emp_timecard_up → status 'uploaded', src 'staff', app_days '[]'
--    (직원 폰은 사장님 급여 화면 계산을 못 하므로 app_days는 비워 둠 → 예약 작업이 DB 출퇴근(pr_punches)·스케줄(pr_plan)로 대조)
--  • 예약 작업 "타임카드 확인"이 사진과 대조 → 'ok' / 'mismatch' → 'ok'면 사장님이 앱을 열 때 autoFinalize가 확정
--  • 사장님이 대화에서 Claude에게 직접 올린 직원 = check_note가 '💬'로 시작 → 그 직원·기간은 직원이 다시 올릴 수 없음 (예약 작업 대상에서도 빠짐)
--  • 확정(공개)·지급된 급여 기간은 올릴 수 없음

alter table public.pr_timecards add column if not exists src text not null default 'owner';
alter table public.pr_timecards drop constraint if exists pr_timecards_src_ok;
alter table public.pr_timecards add constraint pr_timecards_src_ok check (src in ('owner', 'staff', 'chat'));

-- staff: upload own time-card photos (1–4 JPEG data URLs) for a pay period (period_start = 1st or 16th)
create or replace function public.pr_emp_timecard_up(p_no text, p_pin text, p_start date, p_photos jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c record; r record; today date := (now() at time zone 'Asia/Manila')::date;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  if extract(day from p_start) not in (1, 16) or p_start > today or p_start < today - 50 then return jsonb_build_object('ok', false, 'err', 'bad_period'); end if;
  if not public.pr_timecard_ok(p_photos) then return jsonb_build_object('ok', false, 'err', 'bad_photo'); end if;
  if exists (select 1 from public.pr_payrolls where employee_id = c.emp_id and period_start = p_start and (shared_at is not null or status = 'paid')) then
    return jsonb_build_object('ok', false, 'err', 'final'); end if;
  select * into r from public.pr_timecards where employee_id = c.emp_id and period_start = p_start;
  if found and coalesce(r.check_note, '') like '💬%' then return jsonb_build_object('ok', false, 'err', 'owner_done'); end if;
  insert into public.pr_timecards (employee_id, period_start, photos, app_days, src)
    values (c.emp_id, p_start, p_photos, '[]'::jsonb, 'staff')
  on conflict (employee_id, period_start) do update set photos = excluded.photos, app_days = '[]'::jsonb, src = 'staff';
  -- same photos sent again → trigger did not reset; make sure it is checked again anyway
  update public.pr_timecards set status = 'uploaded', check_note = null, checked_at = null, uploaded_at = now()
    where employee_id = c.emp_id and period_start = p_start and status <> 'uploaded';
  return jsonb_build_object('ok', true, 'status', 'uploaded');
end $$;
revoke all on function public.pr_emp_timecard_up(text, text, date, jsonb) from public;
grant execute on function public.pr_emp_timecard_up(text, text, date, jsonb) to anon, authenticated;

-- staff: state of own time cards for the given periods (no photos)
create or replace function public.pr_emp_timecard_state(p_no text, p_pin text, p_starts date[])
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c record;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((select jsonb_agg(jsonb_build_object('period_start', t.period_start, 'status', t.status, 'src', t.src,
      'note', t.check_note, 'n', jsonb_array_length(t.photos), 'uploaded_at', t.uploaded_at, 'owner_done', coalesce(t.check_note, '') like '💬%'))
    from public.pr_timecards t where t.employee_id = c.emp_id and t.period_start = any(p_starts)), '[]'::jsonb));
end $$;
revoke all on function public.pr_emp_timecard_state(text, text, date[]) from public;
grant execute on function public.pr_emp_timecard_state(text, text, date[]) to anon, authenticated;
