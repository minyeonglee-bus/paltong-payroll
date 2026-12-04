-- 2026-11-24: staff phones never saw their warnings / IR / absences. These read RPCs were STABLE, so PostgREST ran them in a
-- READ ONLY transaction, but pr_emp_check writes (sign-in / token bookkeeping) → every call failed with HTTP 405 since
-- at least 11/23. Staff-callable RPCs that start with pr_emp_check must be VOLATILE (the default).
alter function public.pr_emp_warnings(text, text) volatile;
alter function public.pr_emp_absences(text, text) volatile;
alter function public.pr_emp_warn_proof(text, text, uuid) volatile;
-- 2026-12-04: pr_emp_absences went back to STABLE (pr_absence.sql re-run) + pr_emp_exchanges / pr_emp_proof_req were STABLE
-- → staff screens 405 again (~220 fails 12/3–12/4). Source files fixed too (no "stable" on pr_emp_* that call pr_emp_check).
alter function public.pr_emp_exchanges(text, text) volatile;
alter function public.pr_emp_proof_req(text, text) volatile;
