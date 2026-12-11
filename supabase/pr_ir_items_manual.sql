-- 항목별 해명 IR (AI 없이) — 사장님 2026-12-12. ai_state = 'items' 인 IR은 직원이 항목마다 답을 적고(임시저장 가능),
-- 다 적으면 제출(사인). AI 검토·자동 결정 없음 → 사장님이 직접 판단 (참고용 저장 등).
create or replace function public.pr_emp_ir_items_save(p_no text, p_pin text, p_id uuid, p_answers jsonb, p_final boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c record; w public.pr_warnings; it jsonb; a jsonb; txt text; pr jsonb; nimg int := 0; out jsonb := '[]'::jsonb; ex text := ''; miss int := 0; nm text;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  if c.must_change then return jsonb_build_object('ok', false, 'err', 'must_change'); end if;
  if not exists (select 1 from public.pr_signatures where employee_id = c.emp_id) then return jsonb_build_object('ok', false, 'err', 'need_sig'); end if;
  select * into w from public.pr_warnings where id = p_id and employee_id = c.emp_id and status = 'active' and kind = 'ir' for update;
  if w.id is null or w.ai_items is null or w.ai_state is distinct from 'items' then
    return jsonb_build_object('ok', false, 'err', case when w.explain is not null then 'warn_explained' else 'noData' end); end if;
  if now() > w.issued_at + interval '5 days' then return jsonb_build_object('ok', false, 'err', 'warn_late'); end if;
  if jsonb_typeof(p_answers) <> 'array' then return jsonb_build_object('ok', false, 'err', 'bad_value'); end if;
  for it in select * from jsonb_array_elements(w.ai_items) loop
    select x into a from jsonb_array_elements(p_answers) x where (x->>'n')::int = (it->>'n')::int limit 1;
    txt := nullif(left(trim(coalesce(a->>'text', '')), 1000), '');
    pr := coalesce(a->'proof', '[]'::jsonb);
    if not public.pr_warn_proof_ok(pr) then return jsonb_build_object('ok', false, 'err', 'bad_proof', 'n', it->'n'); end if;
    nimg := nimg + jsonb_array_length(pr);
    if txt is null or length(txt) < 5 then miss := miss + 1;
      if p_final then return jsonb_build_object('ok', false, 'err', 'ir_item_text', 'n', it->'n'); end if; end if;
    out := out || jsonb_build_array(jsonb_build_object('n', (it->>'n')::int, 'text', coalesce(txt, ''), 'proof', pr));
    ex := ex || (it->>'n') || '. ' || coalesce(txt, '—') || case when jsonb_array_length(pr) > 0 then ' [📷 ' || jsonb_array_length(pr) || ']' else '' end || E'\n';
  end loop;
  if nimg > 40 then return jsonb_build_object('ok', false, 'err', 'bad_proof'); end if;
  if not p_final then
    update public.pr_warnings set answers = out where id = w.id;
    return jsonb_build_object('ok', true, 'saved', true, 'missing', miss);
  end if;
  update public.pr_warnings set answers = out, explain = left(rtrim(ex, E'\n'), 20000), explain_at = now(), ack_at = coalesce(ack_at, now()), ai_state = 'answered'
   where id = w.id;
  return jsonb_build_object('ok', true, 'ack_at', now(), 'explain_at', now());
end $$;
revoke all on function public.pr_emp_ir_items_save(text, text, uuid, jsonb, boolean) from public;
grant execute on function public.pr_emp_ir_items_save(text, text, uuid, jsonb, boolean) to anon, authenticated;

-- 직원이 저장한 답 다시 불러오기 (사진 포함)
create or replace function public.pr_emp_ir_items_load(p_no text, p_pin text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c record; w public.pr_warnings;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  select * into w from public.pr_warnings where id = p_id and employee_id = c.emp_id and kind = 'ir';
  if w.id is null then return jsonb_build_object('ok', false, 'err', 'noData'); end if;
  return jsonb_build_object('ok', true, 'answers', coalesce(w.answers, '[]'::jsonb));
end $$;
revoke all on function public.pr_emp_ir_items_load(text, text, uuid) from public;
grant execute on function public.pr_emp_ir_items_load(text, text, uuid) to anon, authenticated;

-- ai_state에 'items'(답변 대기) · 'answered'(제출됨) 추가
alter table public.pr_warnings drop constraint if exists pr_warnings_ai_state_chk;
alter table public.pr_warnings add constraint pr_warnings_ai_state_chk check (ai_state is null or ai_state = any (array['draft','open','review','hold','done','items','answered']));
