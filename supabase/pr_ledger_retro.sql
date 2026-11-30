-- 소급 (retro / back pay) ledger kind — owner 2026-11-30 "소급 항목".
-- Pay missed in an earlier payroll gets its own kind instead of 'bonus', so the payslip shows
-- "소급 (지난 급여 누락분)" separately from bonuses. Apply AFTER the app with 'retro' support is deployed.

alter table public.pr_ledger drop constraint if exists pr_ledger_kind_check;
alter table public.pr_ledger add constraint pr_ledger_kind_check check (kind in ('advance','shortage','bonus','retro','other'));

-- move the existing back-pay rows that were recorded as 'bonus'
update public.pr_ledger set kind = 'retro'
where kind = 'bonus' and id in (
  '5452ab04-8bb1-4359-83ec-d8badb606007',  -- Genifer 10/30 누락분 1,054.56
  '2a692246-b2c9-49ac-b255-96d26b0beb0e',  -- June 10/30 누락분 1,018.66
  'daa99492-08c2-473a-af26-77c274e1b4d0'   -- Wilbert 10/30 누락분 1,014.18 (12/1–15)
) or (kind = 'bonus' and note like '20-4 휴게 없음 소급%');   -- Arlyn 296.18

-- saved (unpaid) payroll results that already carry those rows: bonus → retro
update public.pr_payrolls r set
  result = r.result
    || jsonb_build_object(
         'retro', coalesce((select sum((i->>'amount')::numeric) from jsonb_array_elements(r.result->'ledgerItems') i
                             where i->>'kind' = 'bonus' and (i->>'note' like '10/30 근무 누락분%' or i->>'note' like '20-4 휴게 없음 소급%')), 0),
         'bonus', round((r.result->>'bonus')::numeric - coalesce((select sum((i->>'amount')::numeric) from jsonb_array_elements(r.result->'ledgerItems') i
                             where i->>'kind' = 'bonus' and (i->>'note' like '10/30 근무 누락분%' or i->>'note' like '20-4 휴게 없음 소급%')), 0), 2),
         'ledgerItems', (select jsonb_agg(case when i->>'kind' = 'bonus' and (i->>'note' like '10/30 근무 누락분%' or i->>'note' like '20-4 휴게 없음 소급%')
                                               then i || '{"kind":"retro"}' else i end)
                         from jsonb_array_elements(r.result->'ledgerItems') i)),
  updated_at = now()
where exists (select 1 from jsonb_array_elements(coalesce(r.result->'ledgerItems', '[]')) i
              where i->>'kind' = 'bonus' and (i->>'note' like '10/30 근무 누락분%' or i->>'note' like '20-4 휴게 없음 소급%'));
