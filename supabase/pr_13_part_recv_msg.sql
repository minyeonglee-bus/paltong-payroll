-- owner 2026-12-22: partly paid 13th month — the push must not show the November amount; the exact rest is in the app
do $mig$
declare d text := pg_get_functiondef('public.pr_emp_recv(text,text,text,text,text)'::regprocedure); o text; n text;
begin
  o := $q$|| ' ₱' || to_char(amt, 'FM999,999,990.00') || ' · ' || p_via$q$;
  n := $q$|| case when x.paid_on is null and exists (select 1 from public.pr_13_part q where q.employee_id = e.id and q.year = yr) then ' (일부 받은 뒤 나머지)' else ' ₱' || to_char(amt, 'FM999,999,990.00') end || ' · ' || p_via$q$;
  if position(n in d) > 0 then return; end if;
  if position(o in d) = 0 then raise exception 'pr_emp_recv changed — update by hand'; end if;
  execute replace(d, o, n);
end $mig$;
