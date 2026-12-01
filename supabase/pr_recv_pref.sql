-- 💳 받는 방법 — 직원이 직접 정함 (사장님 2026-12-01 "급여나 13몬스 받을 때 직원들이 뭘로 받을지 직접 정확하게")
--  • pr_employees.info.recv = { pay: {via, split, rest}, th13: {via, split, rest}, at }
--      via / rest ∈ CASH · GCASH · MAYA.  split = via로 받을 금액 (null/0 = 전부 via), 나머지는 rest.
--  • GCash · Maya를 고르면 그 번호(09로 시작 11자리)가 꼭 있어야 함 → info.gcash / info.maya
--  • 저장하면: 아직 지급 안 된 급여(pr_payrolls.status <> 'paid')의 result.payout을 직원 선택대로 바꿈 + 사장님 푸시
--  • 13th month는 사장님 지급 기록 창 / 받으셨나요? 카드의 기본값으로 씀 (app.js)

create or replace function public.pr_recv_payout(pref jsonb, net numeric)
returns jsonb language sql immutable as $$
  with v as (select coalesce(pref->>'via', 'CASH') via, coalesce(pref->>'rest', 'CASH') rest,
                    least(coalesce(net, 0), greatest(0, coalesce((pref->>'split')::numeric, 0))) split)
  select case when v.via <> v.rest and v.split > 0 and v.split < coalesce(net, 0)
    then jsonb_build_object('via', v.via, 'split', v.split, 'rest', v.rest, 'by', 'staff',
           'parts', jsonb_build_array(jsonb_build_object('via', v.via, 'amount', v.split),
                                      jsonb_build_object('via', v.rest, 'amount', round(coalesce(net, 0) - v.split, 2))))
    else jsonb_build_object('via', v.via, 'split', 0, 'rest', v.rest, 'by', 'staff',
           'parts', jsonb_build_array(jsonb_build_object('via', v.via, 'amount', coalesce(net, 0)))) end
  from v
$$;

create or replace function public.pr_emp_set_recv(p_no text, p_pin text, p_pay jsonb, p_13 jsonb, p_gcash text default null, p_maya text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c record; e public.pr_employees; ok_v text[] := array['CASH', 'GCASH', 'MAYA']; x jsonb; k text;
        g text := nullif(regexp_replace(coalesce(p_gcash, ''), '\D', '', 'g'), '');
        m text := nullif(regexp_replace(coalesce(p_maya, ''), '\D', '', 'g'), '');
        clean jsonb := '{}'::jsonb; used text[] := '{}'; txt text; n int;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  if c.must_change then return jsonb_build_object('ok', false, 'err', 'must_change'); end if;
  select * into e from public.pr_employees where id = c.emp_id;
  foreach k in array array['pay', 'th13'] loop
    x := case when k = 'pay' then p_pay else p_13 end;
    if x is null or not (x->>'via' = any(ok_v)) then return jsonb_build_object('ok', false, 'err', 'bad_via'); end if;
    if coalesce((x->>'split')::numeric, 0) > 0 then
      if not (coalesce(x->>'rest', '') = any(ok_v)) or x->>'rest' = x->>'via' then return jsonb_build_object('ok', false, 'err', 'bad_rest'); end if;
      if (x->>'split')::numeric > 1000000 then return jsonb_build_object('ok', false, 'err', 'bad_split'); end if;
      clean := clean || jsonb_build_object(k, jsonb_build_object('via', x->>'via', 'split', round((x->>'split')::numeric, 2), 'rest', x->>'rest'));
      used := used || array[x->>'via', x->>'rest'];
    else
      clean := clean || jsonb_build_object(k, jsonb_build_object('via', x->>'via', 'split', null, 'rest', null));
      used := used || array[x->>'via'];
    end if;
  end loop;
  g := coalesce(g, nullif(regexp_replace(coalesce(e.info->>'gcash', ''), '\D', '', 'g'), ''));
  m := coalesce(m, nullif(regexp_replace(coalesce(e.info->>'maya', ''), '\D', '', 'g'), ''));
  if 'GCASH' = any(used) and (g is null or g !~ '^09\d{9}$') then return jsonb_build_object('ok', false, 'err', 'need_gcash'); end if;
  if 'MAYA' = any(used) and (m is null or m !~ '^09\d{9}$') then return jsonb_build_object('ok', false, 'err', 'need_maya'); end if;
  update public.pr_employees
     set info = info || jsonb_build_object('recv', clean || jsonb_build_object('at', now()))
                     || case when g is not null then jsonb_build_object('gcash', g) else '{}'::jsonb end
                     || case when m is not null then jsonb_build_object('maya', m) else '{}'::jsonb end
   where id = e.id;
  -- 아직 지급 안 된 급여: 직원이 고른 대로
  update public.pr_payrolls p set result = jsonb_set(p.result, '{payout}', public.pr_recv_payout(clean->'pay', (p.result->>'net')::numeric))
   where p.employee_id = e.id and p.status <> 'paid' and p.result ? 'net';
  get diagnostics n = row_count;
  txt := (select string_agg(case when q.k = 'pay' then '급여 ' else '13월급 ' end
            || case when coalesce((q.x->>'split')::numeric, 0) > 0
                    then (q.x->>'via') || ' ₱' || to_char((q.x->>'split')::numeric, 'FM999,999,990') || ' + 나머지 ' || (q.x->>'rest')
                    else (q.x->>'via') end, ' · ')
          from (select 'pay' k, clean->'pay' x union all select 'th13', clean->'th13') q);
  begin perform public.pr_notify('💳 받는 방법: ' || e.name || ' — ' || txt || case when n > 0 then ' (지급 전 급여 ' || n || '건 바뀜)' else '' end);
  exception when others then null; end;
  return jsonb_build_object('ok', true, 'changed', n);
end $$;

grant execute on function public.pr_emp_set_recv(text, text, jsonb, jsonb, text, text) to anon, authenticated;

-- 직원 내 정보에서 Maya 번호도 고칠 수 있게
create or replace function public.pr_emp_update_info(p_no text, p_pin text, p_info jsonb, p_birthday date default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare c record; allowed text[] := array['phone','address','gcash','maya','bank_name','bank_acct','sss','philhealth','pagibig','tin','emergency_name','emergency_phone'];
  clean jsonb := '{}'::jsonb; k text;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  if c.must_change then return jsonb_build_object('ok', false, 'err', 'must_change'); end if;
  foreach k in array allowed loop
    if p_info ? k then clean := clean || jsonb_build_object(k, left(trim(coalesce(p_info->>k, '')), 200)); end if;
  end loop;
  update public.pr_employees set info = info || clean, birthday = coalesce(p_birthday, birthday) where id = c.emp_id;
  return jsonb_build_object('ok', true);
end $$;
