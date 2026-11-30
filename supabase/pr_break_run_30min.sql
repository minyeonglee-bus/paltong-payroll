-- owner 2026-12-01 00:42 (after a labor-law check): "no customers but no break" is softened.
--  * only no-customer stretches of 30+ min count as "could have rested" (was 10 min). Rest periods of 5–20 min are
--    compensable working time (Omnibus Rules Book III Rule I Sec. 7), so a 10-min gap is not a usable meal break.
--  * IR wording: "break rule not followed" — no more "dishonesty / deception" (time actually worked is hours worked, Art. 84).
--  * these IRs are recorded only — the daily warning task does not turn them into warnings or suspensions.
-- Applied to the database as migration pr_break_run_30min_no_deceit. Replaces pr_break_run from pr_break_nobreak_20_4.sql.
CREATE OR REPLACE FUNCTION public.pr_break_run()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare o record; e public.pr_employees; st public.pr_settings; sp jsonb; ses tstzmultirange; brk tstzmultirange; busy tstzmultirange;
  need int; taken int; missed int; freem int; paid int; deceit int; base int; over int; rate numeric; amt numeric; lid uuid; irid uuid; n int := 0; d date;
begin
  select * into st from public.pr_settings where id = 1;
  for o in
    select po.id out_id, po.punched_at out_at, po.employee_id,
           (select pi.id from public.pr_punches pi where pi.employee_id = po.employee_id and pi.kind = 'in' and pi.status <> 'void'
             and pi.punched_at < po.punched_at and pi.punched_at > po.punched_at - interval '20 hours' order by pi.punched_at desc limit 1) in_id
      from public.pr_punches po
     where po.kind = 'out' and po.status <> 'void' and po.punched_at > now() - interval '3 days' and po.punched_at < now() - interval '5 minutes'
  loop
    continue when o.in_id is null or exists (select 1 from public.pr_break_days where in_id = o.in_id);
    continue when (select punched_at from public.pr_punches where id = o.in_id) < timestamptz '2026-11-26 06:00+08';
    perform public.pr_break_close(b.id, o.out_at, true) from public.pr_breaks b
      where b.employee_id = o.employee_id and b.end_at is null and b.status = 'ok' and b.start_at < o.out_at;
    select * into e from public.pr_employees where id = o.employee_id;
    ses := tstzmultirange(tstzrange((select punched_at from public.pr_punches where id = o.in_id), o.out_at));
    sp := public.pr_busy_spans(lower(ses), o.out_at);
    continue when sp is null;
    select coalesce(range_agg(tstzrange(greatest(b.start_at, lower(ses)), least(coalesce(b.end_at, o.out_at), o.out_at))), '{}'::tstzmultirange) into brk
      from public.pr_breaks b where b.employee_id = o.employee_id and b.status = 'ok' and b.start_at < o.out_at and coalesce(b.end_at, o.out_at) > lower(ses);
    busy := public.pr_busy_mr(sp);
    base := public.pr_mr_min(ses);
    need := case when e.position = 'rider' or base < 360 or public.pr_no_break_shift(e.id, lower(ses)) then 0 else round(coalesce(st.break_hours, 1) * 60)::int end;
    taken := public.pr_mr_min(brk * ses);
    missed := greatest(0, need - taken);
    -- owner 2026-12-01: only no-customer stretches of 30+ min count as "could have rested"
    -- (rest periods of 5–20 min are compensable working time by law; a 10-min gap is not a usable meal break)
    freem := public.pr_mr_min(ses - busy - brk, 30);
    deceit := least(missed, freem);
    paid := missed - deceit;
    rate := coalesce(nullif(e.daily_rate, 0), 718) / 8.0;
    over := least(paid, greatest(0, (base - need + paid) - 480));
    amt := round((rate * (paid - over) + rate * 1.25 * over) / 60.0, 2);
    d := (lower(ses) at time zone 'Asia/Manila')::date;
    lid := null; irid := null;
    if paid >= 1 and amt > 0 then
      insert into public.pr_ledger (employee_id, kind, biz_date, amount, note, note_en, verified, authorized)
      values (e.id, 'bonus', d, amt,
        '☕ 식사 휴게 못 씀 (손님 계속 있음) ' || to_char(d, 'MM/DD') || ' · ' || paid || '분 지급 (휴게 ' || taken || '/' || need || '분)',
        '☕ Meal break not possible (customers the whole time) ' || to_char(d, 'MM/DD') || ' · ' || paid || ' min paid (break ' || taken || '/' || need || ' min)', true, true)
      returning id into lid;
    end if;
    if deceit >= 10 then
      irid := public.pr_break_ir(e.id, d,
        'Break rule not followed — meal break not taken while there were no customers (automatic check) — shift ' || to_char(d, 'Mon DD') || ' ' || public.pr_hhmi(lower(ses)) || '–' || public.pr_hhmi(o.out_at)
        || ': you rested ' || taken || ' of ' || need || ' min, while there were ' || freem || ' min with no dine-in customers (only quiet stretches of 30 min or more are counted).' || chr(10)
        || 'Rule (notice "Break Time Rules", from Nov 26): take your break when there are no customers. Break time you could have taken but did not is not paid as extra (' || deceit || ' min).' || chr(10)
        || 'If you rested but forgot to press Break start, please say so — pressing Break start/end is required.' || chr(10) || chr(10)
        || 'Please write: why you did not take your break (or did not press Break start) when there were no customers, and what you will do from now on.');
    end if;
    insert into public.pr_break_days (employee_id, in_id, out_id, in_at, out_at, need_min, taken_min, missed_min, free_min, paid_min, deceit_min, amount, ledger_id, spans, ir_id)
    values (e.id, o.in_id, o.out_id, lower(ses), o.out_at, need, taken, missed, freem, paid, deceit, case when paid >= 1 then coalesce(amt, 0) else 0 end, lid, sp, irid);
    if deceit >= 10 then
      perform public.pr_notify('📝 사유서(IR) 자동 요청 · ' || e.name || ' ' || to_char(d, 'MM/DD') || ' — 손님 없는 시간(30분 이상) ' || freem || '분 있었는데 휴게 ' || taken || '/' || need
        || '분만 씀 (' || deceit || '분 안 쉼 · 추가 지급 없음 · 휴게 규칙 미준수, 정직 판단 제외)');
    end if;
    n := n + 1;
  end loop;
  return n;
end $function$;
