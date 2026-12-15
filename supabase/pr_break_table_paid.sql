-- owner 2026-12-15: "브레이크 IR — 테이블 손님 있으면 사유서 다 안 쓰게 하고, 못 쉰 만큼 급여에. 배달 손님은 브레이크 가질 수 있도록"
--  * shift with dine-in (table) customers: no break IR, and every meal-break minute not taken is paid (quiet stretches no longer matter).
--    1–2 min short is clock rounding → ignored unless it was already payable under the old rule.
--  * break overlapping table customers: no IR any more (owner still gets the notification). "Break end not pressed" IR stays.
--  * shift with no table customers at all (deliveries / pickup only): staff can rest, so the old rule stays (not paid + IR).
--    pr_busy_spans already counts tables only, so deliveries never block or flag a break.
-- Patches the live pr_break_run (pr_break_run_30min.sql) and pr_break_close (pr_breaks_auto_ir.sql); stops if the text is not as expected.
-- Only shifts judged from now on; past pr_break_days rows are not touched.
do $mig$
declare s text; a text[][]; i int;
begin
  s := pg_get_functiondef('public.pr_break_run()'::regprocedure);
  a := array[
    ['    paid := missed - deceit;',
     E'    -- owner 2026-12-15: table customers during the shift → no IR, all missed minutes paid\n    if missed >= 3 and public.pr_mr_min(busy * ses) >= 1 then deceit := 0; end if;\n    paid := missed - deceit;'],
    ['(손님 계속 있음)', '(테이블 손님 있음)'],
    ['(customers the whole time)', '(table customers)']];
  for i in 1..array_length(a, 1) loop
    if (length(s) - length(replace(s, a[i][1], ''))) <> length(a[i][1]) then raise exception 'pr_break_run: expected once: %', a[i][1]; end if;
    s := replace(s, a[i][1], a[i][2]);
  end loop;
  execute s;

  s := pg_get_functiondef('public.pr_break_close(uuid,timestamptz,boolean)'::regprocedure);
  a := array[
    ['    if mins >= 5 or p_auto then', E'    -- owner 2026-12-15: no IR for a break that overlaps table customers; only "Break end not pressed"\n    if p_auto then'],
    ['case when mins >= 5 then ''Break taken', 'case when false then ''Break taken'],
    ['case when mins >= 5 then ''why you were', 'case when false then ''why you were'],
    [' → 📝 IR 자동 요청'' else '' (5분 미만 · IR 없음)''', ' → 📝 끝 안 누름 IR 자동 요청'' else '' (IR 없음)''']];
  for i in 1..array_length(a, 1) loop
    if (length(s) - length(replace(s, a[i][1], ''))) <> length(a[i][1]) then raise exception 'pr_break_close: expected once: %', a[i][1]; end if;
    s := replace(s, a[i][1], a[i][2]);
  end loop;
  execute s;
end $mig$;
