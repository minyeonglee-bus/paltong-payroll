-- 항목별 해명 IR — "둘 중 하나" 모드 (사장님 2026-12-13, Lilian 영수증 사진 IR).
-- ai_items 에 grp 가 있으면 선택 모드: 직원이 A(영수증 다 찾아서 항목마다 사진) 또는 B(질문에 정확히 설명) 중 하나를 고름.
--   grp 'A' 항목 = 지출 하나당 영수증 사진 1장 이상 (글은 선택)
--   grp 'B' 항목 = 설명 질문 (20자 이상)
--   선택은 answers 안의 n = 0 항목 text 'A' / 'B' 로 저장.
-- 저장은 병합: 보낸 항목만 바뀌고 안 보낸 항목은 이전 답 그대로 (사진이 많아서 매번 전부 보내지 않게).
-- grp 없는 기존 IR 은 예전 규칙 그대로 (모든 항목 5자 이상, 사진 합계 40장).
create or replace function public.pr_emp_ir_items_save(p_no text, p_pin text, p_id uuid, p_answers jsonb, p_final boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c record; w public.pr_warnings; it jsonb; a jsonb; txt text; pr jsonb; nimg int := 0; out jsonb := '[]'::jsonb; ex text := ''; miss int := 0;
  choice_mode boolean; ch text; g text; first_bad jsonb := null; bad_err text := null; lim int := 40;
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
  choice_mode := exists (select 1 from jsonb_array_elements(w.ai_items) x where x ? 'grp');
  if choice_mode then lim := 320; end if;

  if choice_mode then
    select x->>'text' into ch from jsonb_array_elements(p_answers) x where (x->>'n')::int = 0 limit 1;
    if ch is null then select x->>'text' into ch from jsonb_array_elements(coalesce(w.answers, '[]'::jsonb)) x where (x->>'n')::int = 0 limit 1; end if;
    if ch is not null and ch not in ('A', 'B') then ch := null; end if;
    out := jsonb_build_array(jsonb_build_object('n', 0, 'text', coalesce(ch, ''), 'proof', '[]'::jsonb));
  end if;

  for it in select * from jsonb_array_elements(w.ai_items) loop
    a := null;
    select x into a from jsonb_array_elements(p_answers) x where (x->>'n')::int = (it->>'n')::int limit 1;
    if a is null and choice_mode then select x into a from jsonb_array_elements(coalesce(w.answers, '[]'::jsonb)) x where (x->>'n')::int = (it->>'n')::int limit 1; end if;
    txt := nullif(left(trim(coalesce(a->>'text', '')), 1500), '');
    pr := coalesce(a->'proof', '[]'::jsonb);
    if not public.pr_warn_proof_ok(pr) then return jsonb_build_object('ok', false, 'err', 'bad_proof', 'n', it->'n'); end if;
    nimg := nimg + jsonb_array_length(pr);
    g := it->>'grp';
    if not choice_mode then
      if txt is null or length(txt) < 5 then miss := miss + 1;
        if p_final then return jsonb_build_object('ok', false, 'err', 'ir_item_text', 'n', it->'n'); end if; end if;
    elsif g = 'A' and ch = 'A' and jsonb_array_length(pr) = 0 then
      miss := miss + 1; if first_bad is null then first_bad := it->'n'; bad_err := 'ir_item_photo'; end if;
    elsif g = 'B' and ch = 'B' and (txt is null or length(txt) < 20) then
      miss := miss + 1; if first_bad is null then first_bad := it->'n'; bad_err := 'ir_item_text'; end if;
    end if;
    out := out || jsonb_build_array(jsonb_build_object('n', (it->>'n')::int, 'text', coalesce(txt, ''), 'proof', pr));
    if not choice_mode or g = ch then
      ex := ex || (it->>'n') || '. ' || coalesce(txt, '—') || case when jsonb_array_length(pr) > 0 then ' [📷 ' || jsonb_array_length(pr) || ']' else '' end || E'\n';
    end if;
  end loop;
  if nimg > lim then return jsonb_build_object('ok', false, 'err', 'bad_proof'); end if;

  if not p_final then
    update public.pr_warnings set answers = out where id = w.id;
    return jsonb_build_object('ok', true, 'saved', true, 'missing', miss, 'choice', ch);
  end if;
  if choice_mode and ch is null then return jsonb_build_object('ok', false, 'err', 'ir_choice'); end if;
  if first_bad is not null then return jsonb_build_object('ok', false, 'err', bad_err, 'n', first_bad); end if;
  if choice_mode then
    ex := case when ch = 'A' then '[선택 A — 영수증 사진 / Chose A — receipts]' else '[선택 B — 설명 / Chose B — explanation]' end || E'\n' || ex;
  end if;
  update public.pr_warnings set answers = out, explain = left(rtrim(ex, E'\n'), 20000), explain_at = now(), ack_at = coalesce(ack_at, now()), ai_state = 'answered'
   where id = w.id;
  return jsonb_build_object('ok', true, 'ack_at', now(), 'explain_at', now());
end $$;
revoke all on function public.pr_emp_ir_items_save(text, text, uuid, jsonb, boolean) from public;
grant execute on function public.pr_emp_ir_items_save(text, text, uuid, jsonb, boolean) to anon, authenticated;
