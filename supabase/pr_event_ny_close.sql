-- owner 2026-12-28: Dec 31 / Jan 1 sign-up closed — staff can no longer change their answer (the app also hides the card).
do $do$
declare d text := pg_get_functiondef('public.pr_emp_event_set(text,text,text,date,text)'::regprocedure); n text;
begin
  if d like '%p_event = ''ny2027'' or p_day <= td%' then return; end if;
  n := replace(d, 'if p_day <= td then', 'if p_event = ''ny2027'' or p_day <= td then');
  if n = d then raise exception 'anchor not found'; end if;
  execute n;
end $do$;
