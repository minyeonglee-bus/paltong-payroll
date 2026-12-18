-- Log every refused clock in/out ("away": not on store Wi-Fi and GPS not within radius)
-- so "I was there but it wouldn't let me" can be checked later (owner request 2026-12-18).
-- dist null + lat null = the phone sent no location at all (permission off / GPS timeout).

create table if not exists public.pr_punch_fail (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  employee_id uuid references public.pr_employees(id) on delete cascade,
  kind text,
  lat double precision,
  lng double precision,
  dist_m integer,
  radius_m integer,
  ip text
);
create index if not exists pr_punch_fail_emp_at on public.pr_punch_fail (employee_id, at desc);
alter table public.pr_punch_fail enable row level security;
revoke all on public.pr_punch_fail from anon, authenticated;

CREATE OR REPLACE FUNCTION public.pr_punch3(p_no text, p_pin text, p_kind text, p_reason text, p_lat double precision, p_lng double precision)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare s public.pr_settings; ip text := public.pr_client_ip(); dist double precision; how text; res jsonb; e uuid; n int;
begin
  if p_kind = 'in' then
    select c.emp_id into e from public.pr_emp_check(p_no, p_pin) c where c.err is null;
    if e is not null then
      n := public.pr_warn_pending(e);
      if n > 0 then return jsonb_build_object('ok', false, 'err', 'warn_pending', 'n', n); end if;
    end if;
  end if;
  select * into s from public.pr_settings where id = 1;
  if p_lat is not null and p_lng is not null and s.store_lat is not null then
    dist := 2 * 6371000 * asin(sqrt(power(sin(radians(p_lat - s.store_lat) / 2), 2) + cos(radians(s.store_lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - s.store_lng) / 2), 2)));
  end if;
  how := case when ip is not null and ip = any(s.store_ips) then 'wifi' when dist is not null and dist <= s.store_radius_m then 'gps' else null end;
  if s.punch_guard and how is null then
    select c.emp_id into e from public.pr_emp_check(p_no, p_pin) c where c.err is null;
    if e is null then return public.pr_punch2(p_no, p_pin, p_kind, p_reason); end if;
    begin
      insert into public.pr_punch_fail (employee_id, kind, lat, lng, dist_m, radius_m, ip)
      values (e, p_kind, p_lat, p_lng, round(dist)::int, s.store_radius_m, ip);
    exception when others then null;  -- logging must never block the answer
    end;
    return jsonb_build_object('ok', false, 'err', 'away', 'dist', round(dist));
  end if;
  res := public.pr_punch2(p_no, p_pin, p_kind, p_reason);
  if (res ->> 'ok')::boolean and res ->> 'dup' is null then
    update public.pr_punches set ip = public.pr_client_ip(), lat = p_lat, lng = p_lng, where_ok = coalesce(how, 'off')
     where id = (select x.id from public.pr_punches x join public.pr_emp_check(p_no, p_pin) c on x.employee_id = c.emp_id order by x.punched_at desc limit 1);
  end if;
  return res;
end $function$;
