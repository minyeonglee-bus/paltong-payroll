-- owner 2026-12-29: Dec 16–30 pay is handed out early → once that payroll is paid, no more advances for that period (nothing left to deduct from).
do $do$
declare d text := pg_get_functiondef('public.pr_adv_limit(uuid)'::regprocedure); n text;
begin
  if d like '%paid_block%' then return; end if;
  n := replace(d, $a$  ded := shortage + other + late + gov;$a$, $a$  ded := shortage + other + late + gov;
  if s = date '2026-12-16' and exists (select 1 from public.pr_payrolls p where p.employee_id = p_emp and p.period_start = s and p.status = 'paid') then   -- paid_block
    return jsonb_build_object('start', s, 'end', f, 'days', n, 'pay', pay, 'used', adv, 'shortage', shortage, 'other', other, 'late', late, 'late_min', late_min, 'gov', gov, 'limit', 0, 'left', 0, 'paid', true);
  end if;$a$);
  if n = d then raise exception 'pr_adv_limit: patch point not found'; end if;
  execute n;
end $do$;
