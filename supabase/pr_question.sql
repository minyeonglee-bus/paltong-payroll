-- ❓ Owner question popup (owner 2026-12-04): a multiple-choice question shown to chosen staff after login,
-- locked until answered. Choices that need a reason (e.g. "I don't know → why?") make the text box required.
-- Staff RPCs call pr_emp_check (writes) → must stay VOLATILE (see CLAUDE.md).
create table if not exists public.pr_questions (
  id text primary key,
  title jsonb not null,            -- {"en": "...", "ko": "..."}
  body jsonb,                      -- {"en": "...", "ko": "..."}
  choices jsonb not null,          -- [{"key":"away","en":"...","ko":"...","reason":false}, ...]
  emp_ids uuid[] not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.pr_question_resp (
  question_id text not null references public.pr_questions(id) on delete cascade,
  employee_id uuid not null references public.pr_employees(id),
  choice text not null,
  reason text,
  answered_at timestamptz not null default now(),
  primary key (question_id, employee_id)
);
alter table public.pr_questions enable row level security;
alter table public.pr_question_resp enable row level security;
revoke all on public.pr_questions, public.pr_question_resp from anon, authenticated;

create or replace function public.pr_emp_question_get(p_no text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  return jsonb_build_object('ok', true, 'questions', coalesce((
    select jsonb_agg(jsonb_build_object('id', q.id, 'title', q.title, 'body', q.body, 'choices', q.choices) order by q.created_at)
      from public.pr_questions q
     where q.active and c.emp_id = any(q.emp_ids)
       and not exists (select 1 from public.pr_question_resp r where r.question_id = q.id and r.employee_id = c.emp_id)), '[]'::jsonb));
end $$;

create or replace function public.pr_emp_question_answer(p_no text, p_pin text, p_id text, p_choice text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c record; q public.pr_questions; ch jsonb; rs text := nullif(left(trim(coalesce(p_reason, '')), 1000), '');
begin
  select * into c from public.pr_emp_check(p_no, p_pin);
  if c.err is not null then return jsonb_build_object('ok', false, 'err', c.err); end if;
  select * into q from public.pr_questions where id = p_id and active and c.emp_id = any(emp_ids);
  if q.id is null then return jsonb_build_object('ok', false, 'err', 'noData'); end if;
  select x into ch from jsonb_array_elements(q.choices) x where x->>'key' = p_choice;
  if ch is null then return jsonb_build_object('ok', false, 'err', 'bad_value'); end if;
  if coalesce((ch->>'reason')::boolean, false) and (rs is null or length(rs) < 5) then return jsonb_build_object('ok', false, 'err', 'need_reason'); end if;
  insert into public.pr_question_resp (question_id, employee_id, choice, reason) values (q.id, c.emp_id, p_choice, rs)
  on conflict (question_id, employee_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.pr_emp_question_get(text, text), public.pr_emp_question_answer(text, text, text, text, text) from public;
grant execute on function public.pr_emp_question_get(text, text), public.pr_emp_question_answer(text, text, text, text, text) to anon, authenticated;
