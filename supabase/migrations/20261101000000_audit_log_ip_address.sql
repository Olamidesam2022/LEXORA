alter table public.audit_logs
  add column if not exists ip_address inet;
