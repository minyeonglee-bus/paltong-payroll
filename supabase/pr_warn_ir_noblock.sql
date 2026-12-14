-- IR no longer blocks clock in (owner 2026-12-14: IRs can be long, staff must still clock in/out/break).
-- Only an unsigned WARNING blocks clock in now. Same rule otherwise as pr_warn_punch_block.sql (+ ai_state draft).
create or replace function public.pr_warn_pending(p_emp uuid)
returns integer language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from public.pr_warnings w
   where w.employee_id = p_emp and w.status = 'active' and w.ack_at is null and w.refused_at is null
     and w.ai_state is distinct from 'draft'
     and w.kind is distinct from 'ir';
$$;
revoke all on function public.pr_warn_pending(uuid) from public, anon, authenticated;
