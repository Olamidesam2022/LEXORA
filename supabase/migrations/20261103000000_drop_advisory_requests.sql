begin;

drop policy if exists advisory_select_roles on public.advisory_requests;
drop policy if exists advisory_insert_roles on public.advisory_requests;
drop policy if exists advisory_update_submitter_or_manager on public.advisory_requests;
drop policy if exists advisory_no_hard_delete on public.advisory_requests;
drop table if exists public.advisory_requests;

commit;
