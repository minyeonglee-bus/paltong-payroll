-- Ledger rows recorded after a payroll was finalized (owner 2026-12-20: Dec 16–30 finalized early by schedule —
-- "가불은 30일 급여에서 계속 공제", 22:41 "12월엔 다음해로 기본급 및 공제금 안넘어가게").
-- A row dated inside a finalized-but-not-paid payroll is added to that payroll's saved result and attached (payroll_id):
--   advance → advances · shortage (verified + authorized, waiter or self-chosen) → shortage · other → otherDeduction  (deductions)
--   bonus → bonus · retro → retro  (gross)
-- net (rounded up) and payout parts follow. result.lateAdv keeps the ids added this way, so an edit or delete is reversed exactly once.

create or replace function public.pr_late_led_ok(l public.pr_ledger) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select l.kind in ('advance', 'other', 'bonus', 'retro')
      or (l.kind = 'shortage' and l.verified and l.authorized
          and (l.self_req_at is not null or exists (select 1 from public.pr_employees e where e.id = l.employee_id and e.position = 'waiter')))
$$;
revoke all on function public.pr_late_led_ok(public.pr_ledger) from public, anon, authenticated;

drop function if exists public.pr_late_adv_apply(uuid, public.pr_ledger, int);
create or replace function public.pr_late_adv_apply(p_pay uuid, l public.pr_ledger, p_sign int)
returns void language plpgsql security definer set search_path to 'public' as $$
declare r jsonb; amt numeric := round(l.amount * p_sign, 2); plus boolean := l.kind in ('bonus', 'retro');
  fld text := case l.kind when 'advance' then 'advances' when 'shortage' then 'shortage' when 'other' then 'otherDeduction' when 'bonus' then 'bonus' else 'retro' end;
  gross numeric; ded numeric; net numeric; pay jsonb; parts jsonb; ids jsonb;
begin
  select result into r from public.pr_payrolls where id = p_pay for update;
  if r is null or r->>'net' is null then return; end if;
  gross := round(coalesce((r->>'gross')::numeric, 0) + case when plus then amt else 0 end, 2);
  ded := round(coalesce((r->>'deductions')::numeric, 0) + case when plus then 0 else amt end, 2);
  net := ceil(round(gross - ded, 2));
  r := r || jsonb_build_object(fld, round(coalesce((r->>fld)::numeric, 0) + amt, 2), 'gross', gross, 'deductions', ded, 'net', net);
  ids := coalesce(r->'lateAdv', '[]'::jsonb);
  if p_sign > 0 then
    r := jsonb_set(r, '{ledgerItems}', coalesce(r->'ledgerItems', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('kind', l.kind, 'biz_date', l.biz_date, 'amount', l.amount,
           'note', coalesce(l.note, ''), 'note_en', coalesce(l.note_en, ''), 'verified', l.verified, 'authorized', l.authorized, 'id', l.id)));
    r := jsonb_set(r, '{lateAdv}', ids || to_jsonb(l.id::text));
  else
    r := jsonb_set(r, '{ledgerItems}', coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(r->'ledgerItems', '[]'::jsonb)) x where x->>'id' is distinct from l.id::text), '[]'::jsonb));
    r := jsonb_set(r, '{lateAdv}', coalesce((select jsonb_agg(x) from jsonb_array_elements(ids) x where x #>> '{}' <> l.id::text), '[]'::jsonb));
  end if;
  -- payout: a split keeps its first part (if it still fits), the rest goes to the second part
  pay := r->'payout';
  if pay is not null then
    parts := coalesce(pay->'parts', '[]'::jsonb);
    if jsonb_array_length(parts) = 2 and (parts->0->>'amount')::numeric < net then
      parts := jsonb_set(parts, '{1,amount}', to_jsonb(round(net - (parts->0->>'amount')::numeric, 2)));
    elsif jsonb_array_length(parts) >= 1 then
      parts := jsonb_build_array(jsonb_set(parts->0, '{amount}', to_jsonb(net)));
      pay := pay || jsonb_build_object('split', 0);
    end if;
    r := jsonb_set(r, '{payout}', pay || jsonb_build_object('parts', parts));
  end if;
  update public.pr_payrolls set result = r where id = p_pay;
end $$;
revoke all on function public.pr_late_adv_apply(uuid, public.pr_ledger, int) from public, anon, authenticated;

create or replace function public.pr_late_adv_trg() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare pid uuid;
begin
  -- undo an earlier late add (edit or delete)
  if tg_op in ('UPDATE', 'DELETE') and old.payroll_id is not null
     and exists (select 1 from public.pr_payrolls p where p.id = old.payroll_id and p.status <> 'paid' and p.result->'lateAdv' ? old.id::text) then
    if tg_op = 'DELETE' then perform public.pr_late_adv_apply(old.payroll_id, old, -1); return old; end if;
    if (new.amount, new.kind, new.biz_date, new.employee_id, new.verified, new.authorized) is distinct from (old.amount, old.kind, old.biz_date, old.employee_id, old.verified, old.authorized) then
      perform public.pr_late_adv_apply(old.payroll_id, old, -1);
      new.payroll_id := null;
    else
      return new;   -- nothing that changes the money (e.g. the note)
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  -- attach-only updates (the app finalizing a payroll) are left alone
  if new.payroll_id is not null or not public.pr_late_led_ok(new) then return new; end if;
  select p.id into pid from public.pr_payrolls p
   where p.employee_id = new.employee_id and new.biz_date between p.period_start and p.period_end
     and p.shared_at is not null and p.status <> 'paid' and p.result->>'net' is not null
   limit 1;
  if pid is null then return new; end if;
  new.payroll_id := pid;
  perform public.pr_late_adv_apply(pid, new, 1);
  return new;
end $$;

drop trigger if exists pr_late_adv on public.pr_ledger;
create trigger pr_late_adv before insert or update or delete on public.pr_ledger
  for each row execute function public.pr_late_adv_trg();
