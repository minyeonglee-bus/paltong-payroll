-- owner 2026-12-28: staff see the schedule of coworkers in the same position (yesterday .. +14 days).
-- pr_emp_view: add 'team' [{name, days: {day: shift}}]. Leave of any kind is returned as 'off' (no reason shown).
do $do$
declare d text := pg_get_functiondef('public.pr_emp_view(text,text)'::regprocedure); n text;
begin
  if d like '%''team''%' then return; end if;
  n := replace(d, $a$    'mentions', coalesce($a$, $b$    'team', case when e.active and e.resigned_on is null then coalesce((select jsonb_agg(jsonb_build_object('name', o.name, 'days',
        (select jsonb_object_agg(g.d, case when z.s = 'sil' then 'off' else z.s end) from (select ((now() at time zone 'Asia/Manila')::date + i) d from generate_series(-1, 14) i) g
           cross join lateral (select public.pr_plan_for(o.id, g.d) s) z where z.s is not null)) order by o.name)
      from public.pr_employees o where o.position = e.position and o.active and o.resigned_on is null and o.id <> e.id and o.name <> 'test'
        and not coalesce((o.info->>'no_payroll')::boolean, false)), '[]'::jsonb) else '[]'::jsonb end,
    'mentions', coalesce($b$);
  if n = d then raise exception 'anchor not found'; end if;
  execute n;
end $do$;
