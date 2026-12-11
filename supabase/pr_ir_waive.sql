-- 해명 포기 (사장님 2026-12-12): 항목별 IR(ai_state='items')에서 직원이 "해명 포기"를 고르거나 기한(5일)까지 제출 안 하면
-- src='ref_waived' 로 남겨 두고, 같은 직원에게 캐시북 IR·경고가 새로 생기면(재발) 무조건 경고로 넘겨요.
create or replace function public.pr_emp_ir_waive(p_no text, p_pin text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c record; w public.pr_warnings;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  if c.must_change then return jsonb_build_object('ok', false, 'err', 'must_change'); end if;
  if not exists (select 1 from public.pr_signatures where employee_id = c.emp_id) then return jsonb_build_object('ok', false, 'err', 'need_sig'); end if;
  select * into w from public.pr_warnings where id = p_id and employee_id = c.emp_id and status = 'active' and kind = 'ir' for update;
  if w.id is null or w.ai_state is distinct from 'items' then
    return jsonb_build_object('ok', false, 'err', case when w.explain is not null then 'warn_explained' else 'noData' end); end if;
  update public.pr_warnings set explain = 'WAIVED — the employee chose not to explain (해명 포기). If it happens again, this is converted to a warning automatically. / 해명 포기 — 재발 시 무조건 경고로 전환.',
    explain_at = now(), ack_at = coalesce(ack_at, now()), ai_state = 'answered', src = 'ref_waived'
   where id = w.id;
  return jsonb_build_object('ok', true, 'ack_at', now(), 'explain_at', now());
end $$;
revoke all on function public.pr_emp_ir_waive(text, text, uuid) from public;
grant execute on function public.pr_emp_ir_waive(text, text, uuid) to anon, authenticated;

-- 기한 지나도 제출 안 한 항목별 IR = 해명 포기
create or replace function public.pr_ir_items_lapse() returns void language sql security definer set search_path = public as $$
  update public.pr_warnings set ai_state = 'answered', src = 'ref_waived',
    explain = 'WAIVED — no explanation was received by the deadline (해명 기한 경과 = 해명 포기). If it happens again, this is converted to a warning automatically. / 재발 시 무조건 경고로 전환.',
    explain_at = now()
   where kind = 'ir' and status = 'active' and ai_state = 'items' and explain is null and now() > issued_at + interval '5 days';
$$;

-- 재발: 같은 직원에게 캐시북 IR·경고가 새로 생기면 → 해명 포기한 IR을 경고로 전환
create or replace function public.pr_ir_waived_recur() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.pr_warnings; nm text;
begin
  if new.status <> 'active' or new.cat <> 'cashbook' or coalesce(new.src, '') in ('ref_waived', 'ref_waived_conv', 'ref_waived_done') then return new; end if;
  perform public.pr_ir_items_lapse();
  for r in select * from public.pr_warnings where employee_id = new.employee_id and id <> new.id and kind = 'ir' and status = 'active' and src = 'ref_waived' for update loop
    update public.pr_warnings set src = 'ref_waived_done' where id = r.id;
    insert into public.pr_warnings (employee_id, day, cat, kind, status, counted, issued_at, detail, action, src, proof)
    values (r.employee_id, new.day, 'cashbook', 'warning', 'active', true, now(),
      'WARNING — explanation waived, then repeated.' || E'\n\n'
        || 'On ' || to_char(r.day, 'Mon DD, YYYY') || ' you received a notice to explain:' || E'\n'
        || split_part(r.detail, E'\n', 1) || E'\n'
        || 'You did not explain it (waived / no answer by the deadline). You were told that if it happened again it would be converted to a warning.' || E'\n'
        || 'A new cashbook incident was recorded on ' || to_char(new.day, 'Mon DD, YYYY') || ', so the earlier notice is now a WARNING.'
        || E'\n\n/ ' || public.pr_md(r.day) || ' 해명 요청 → 해명 포기(또는 기한 내 미제출). ' || public.pr_md(new.day) || ' 캐시북 재발로 경고 전환.',
      '경고 — 해명 포기 후 재발 (자동 전환) / Warning — explanation waived, then repeated (automatic)',
      'ref_waived_conv', '[]'::jsonb);
    nm := (select name from public.pr_employees where id = r.employee_id);
    perform public.pr_notify('⚠️ 자동 경고 · ' || coalesce(nm, '') || E'\n' || public.pr_md(r.day) || ' 해명 포기한 IR → ' || public.pr_md(new.day) || ' 캐시북 재발로 경고 전환');
  end loop;
  return new;
end $$;
drop trigger if exists pr_ir_waived_recur on public.pr_warnings;
create trigger pr_ir_waived_recur after insert on public.pr_warnings for each row execute function public.pr_ir_waived_recur();
