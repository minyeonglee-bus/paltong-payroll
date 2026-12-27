-- 주방 Lorence 단독 근무 금지 (사장님 2026-12-27) + 주방 수동 스케줄 유지 날짜
--  • Lorence가 나오는 날은 나머지 주방 인원만으로 24시간을 채우고(3명 8-18/18-4/22-8, 2명 8-20/20-8),
--    Lorence는 그 위에 겹쳐서 근무: 나머지 2명이면 18-4, 3명 이상이면 20-6
--  • 나머지가 1명뿐이면 불가능 → "Lorence 단독" 경고
--  • pr_settings.kitchen_manual_through 까지는 자동 스케줄이 주방 표를 건드리지 않음 (riders_manual_through 와 같은 방식)
alter table public.pr_settings add column if not exists kitchen_manual_through date;
do $do$ declare d text; n text; a text; b text;
begin
  d := pg_get_functiondef('public.pr_auto_schedule(date,boolean)'::regprocedure);
  if position('kitchen_manual_through' in d) > 0 then return; end if;
  -- 1) 주방 수동 유지 (두 곳)
  a := $a$(a.team = 'riders' and sun + g <= (select s.riders_manual_through from pr_settings s where s.id = 1))$a$;
  n := replace(d, a, a || $a$ or (a.team = 'kitchen' and sun + g <= (select s.kitchen_manual_through from pr_settings s where s.id = 1))$a$);
  if (length(n) - length(d)) <> 2 * length($a$ or (a.team = 'kitchen' and sun + g <= (select s.kitchen_manual_through from pr_settings s where s.id = 1))$a$) then raise exception 'manual patch'; end if;
  d := n;
  -- 2) 나머지 인원만으로 하루를 채우는 시프트
  n := replace(d, $a$  warn text[]; best_warn$a$, $a$  lon int; warn text[]; best_warn$a$); if n = d then raise exception 'declare patch'; end if; d := n;
  n := replace(d, $a$        fx := null; fx2 := null;$a$, $a$        lon := null;
        if tm = 'kitchen' and exists (select 1 from _ad y join _ap a on a.emp = y.emp where a.team = tm and y.i = k and y.st = 'work' and a.name = 'Lorence') then
          lon := n - 1;   -- everyone but Lorence covers the whole day; he only overlaps (owner 2026-12-27)
          slots := case when lon >= 4 then array['8-18','18-4','20-6','22-8'] when lon = 3 then array['8-18','18-4','22-8']
                        when lon = 2 then array['8-20','20-8'] when lon = 1 then array['8-20'] else '{}'::text[] end;
        end if;
        fx := null; fx2 := null;$a$); if n = d then raise exception 'slots patch'; end if; d := n;
  -- 3) Lorence 시프트
  a := $a$            select s0 into fslot from unnest(slots) s0 where public.pr_sh_start(s0) >= 18
              order by (k * 24 + public.pr_sh_start(s0) - st >= 10) desc, random() limit 1;$a$;
  b := $a$            fslot := case when lon >= 3 then '20-6' when lon = 2 then '18-4' else '20-8' end;
            if lon < 2 then warn := warn || ('Lorence ' || to_char(sun + k, 'MM/DD') || ' 단독'); end if;$a$;
  n := replace(d, a, b); if n = d then raise exception 'lorence patch'; end if; d := n;
  n := replace(d, $a$              slots := array_remove(slots, fslot);
$a$, ''); if n = d then raise exception 'remove patch'; end if;
  execute n;
end $do$;
