-- Advances taken after a payroll was finalized (owner 2026-12-20: Dec 16–30 finalized early by schedule,
-- "가불은 30일 급여에서 계속 공제"). An advance dated inside a finalized-but-not-paid payroll is added to that payroll:
-- result.advances / deductions / net / payout and result.ledgerItems are updated, and the ledger row is attached (payroll_id).
-- result.lateAdv keeps the ids added this way, so editing or deleting one of them is reversed exactly once.
-- Other kinds (bonus, shortage, other, retro) are left unattached → the app takes them in the next payroll.

create or replace function public.pr_late_adv_apply(p_pay uuid, l public.pr_ledger, p_sign int)
returns void language plpgsql security definer set search_path to 'public' as $$
declare r jsonb; amt numeric := round(l.amount * p_sign, 2); ded numeric; net numeric; pay jsonb; parts jsonb; ids jsonb;
begin
  select result into r from public.pr_payrolls where id = p_pay for update;
  if r is null or r->>'net' is null then return; end if;
  ded := round(coalesce((r->>'deductions')::numeric, 0) + amt, 2);
  net := ceil(round(coalesce((r->>'gross')::numeric, 0) - ded, 2));
  r := r || jsonb_build_object('advances', round(coalesce((r->>'advances')::numeric, 0) + amt, 2), 'deductions', ded, 'net', net);
  ids := coalesce(r->'lateAdv', '[]'::jsonb);
  if p_sign > 0 then
    r := jsonb_set(r, '{ledgerItems}', coalesce(r->'ledgerItems', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('kind', 'advance', 'biz_date', l.biz_date, 'amount', l.amount,
           'note', coalesce(l.note, ''), 'note_en', '', 'verified', l.verified, 'authorized', l.authorized, 'id', l.id)));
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
  if tg_op in ('UPDATE', 'DELETE') and old.kind = 'advance' and old.payroll_id is not null
     and exists (select 1 from public.pr_payrolls p where p.id = old.payroll_id and p.status <> 'paid' and p.result->'lateAdv' ? old.id::text) then
    if tg_op = 'DELETE' then perform public.pr_late_adv_apply(old.payroll_id, old, -1); return old; end if;
    if new.amount is distinct from old.amount or new.kind is distinct from old.kind or new.biz_date is distinct from old.biz_date or new.employee_id is distinct from old.employee_id then
      perform public.pr_late_adv_apply(old.payroll_id, old, -1);
      new.payroll_id := null;
    else
      return new;   -- nothing that changes the money (e.g. note)
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  -- only rows the app would put in a payroll: new advances, or an edited late one (attach-only updates are left alone)
  if new.kind <> 'advance' or new.payroll_id is not null then return new; end if;
  if tg_op = 'UPDATE' and old.payroll_id is not null and not (old.kind = 'advance') then return new; end if;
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
