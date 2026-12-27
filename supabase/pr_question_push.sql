-- owner 2026-12-28: ask one person "can you work?" with the question popup (pr_question.sql).
-- 1) optional last day (until) → an old question stops showing  2) the answer is pushed to the owner
alter table public.pr_questions add column if not exists until date;
do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('public.pr_emp_question_get(text,text)'::regprocedure);
  if d not like '%q.until%' then
    n := replace(d, 'where q.active and', 'where q.active and (q.until is null or q.until >= (now() at time zone ''Asia/Manila'')::date) and');
    if n = d then raise exception 'anchor get'; end if; execute n;
  end if;
  d := pg_get_functiondef('public.pr_emp_question_answer(text,text,text,text,text)'::regprocedure);
  if d not like '%(until is null%' then
    n := replace(d, 'where id = p_id and active and', 'where id = p_id and active and (until is null or until >= (now() at time zone ''Asia/Manila'')::date) and');
    if n = d then raise exception 'anchor answer'; end if; execute n;
  end if;
end $do$;
create or replace function public.pr_question_resp_push() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.pr_notify((select '❓ ' || e.name || ': ' || coalesce((select coalesce(x->>'ko', x->>'en') from jsonb_array_elements(q.choices) x where x->>'key' = new.choice limit 1), new.choice)
        || E'\n' || coalesce(q.title->>'ko', q.title->>'en') || coalesce(E'\n' || new.reason, '')
      from public.pr_questions q, public.pr_employees e where q.id = new.question_id and e.id = new.employee_id));
  exception when others then null; end;   -- a push problem never blocks the answer
  return new;
end $$;
revoke all on function public.pr_question_resp_push() from public, anon, authenticated;
drop trigger if exists pr_question_resp_push on public.pr_question_resp;
create trigger pr_question_resp_push after insert on public.pr_question_resp for each row execute function public.pr_question_resp_push();
