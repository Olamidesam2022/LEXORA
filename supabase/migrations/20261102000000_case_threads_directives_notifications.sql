begin;

-- Preserve the source records before any advisory data migration.
create table if not exists public.advisory_requests_legacy_backup as
  select *, now() as backed_up_at from public.advisory_requests where false;
alter table public.advisory_requests_legacy_backup enable row level security;
insert into public.advisory_requests_legacy_backup
select a.*, now() from public.advisory_requests a
where not exists (select 1 from public.advisory_requests_legacy_backup b where b.id = a.id);

create table if not exists public.case_comments (
  id uuid primary key default gen_random_uuid(), matter_id uuid not null references public.matters(id) on delete cascade,
  content text not null, created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), edited_at timestamptz,
  is_legacy boolean not null default false, legacy_label text
);
create table if not exists public.case_directives (
  id uuid primary key default gen_random_uuid(), matter_id uuid not null references public.matters(id) on delete cascade,
  title text not null, instructions text not null, priority text not null default 'normal' check(priority in ('low','normal','high','urgent')),
  due_at timestamptz, status text not null default 'issued' check(status in ('issued','acknowledged','in_progress','completed','unable_to_comply')),
  unable_reason text, issued_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((status='unable_to_comply' and nullif(btrim(unable_reason),'') is not null) or status<>'unable_to_comply')
);
create table if not exists public.case_directive_assignees (
  directive_id uuid not null references public.case_directives(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade, primary key(directive_id,user_id)
);
create table if not exists public.case_attachments (
  id uuid primary key default gen_random_uuid(), matter_id uuid not null references public.matters(id) on delete cascade,
  comment_id uuid references public.case_comments(id) on delete cascade,
  directive_id uuid references public.case_directives(id) on delete cascade,
  name text not null, storage_path text not null unique, mime_type text not null,
  size_bytes bigint not null check(size_bytes between 1 and 20971520),
  uploaded_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(),
  check (comment_id is null or directive_id is null),
  check (mime_type in ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/jpeg','image/png'))
);
create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_enabled boolean not null default true, in_app_enabled boolean not null default true,
  event_preferences jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now()
);
create table if not exists public.notification_queue (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null, matter_id uuid references public.matters(id) on delete cascade, payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0, available_at timestamptz not null default now(), processed_at timestamptz, last_error text,
  created_at timestamptz not null default now()
);
alter table public.notifications add column if not exists event_type text;
alter table public.notifications add column if not exists matter_id uuid references public.matters(id) on delete cascade;
alter table public.notifications add column if not exists link text;
alter table public.notifications add column if not exists queue_id uuid unique;
create index if not exists case_comments_matter_created_idx on public.case_comments(matter_id,created_at);
create index if not exists case_directives_matter_status_idx on public.case_directives(matter_id,status,due_at);
create index if not exists notification_queue_pending_idx on public.notification_queue(available_at) where processed_at is null;

-- Transfer only requests that can be matched unambiguously to an existing matter title.
insert into public.case_comments(matter_id,content,created_by,created_at,is_legacy,legacy_label)
select m.id,
       'Title: ' || a.title || E'\nRequester: ' || a.requested_by || E'\nDepartment: ' || a.department ||
       E'\nStatus: ' || a.status || E'\nPriority: ' || a.priority ||
       coalesce(E'\nDue date: ' || a.due_date::text,'') || coalesce(E'\nAssigned to: ' || a.assigned_to,'') ||
       coalesce(E'\n\n' || a.description,''),
       a.created_by, a.created_at, true, 'Legacy advisory request'
from public.advisory_requests a
join public.matters m on lower(btrim(m.title))=lower(btrim(a.title)) and m.deleted_at is null
where a.deleted_at is null
  and (select count(*) from public.matters m2 where m2.deleted_at is null and lower(btrim(m2.title))=lower(btrim(a.title)))=1
  and not exists (select 1 from public.case_comments c where c.is_legacy and c.content like 'Title: ' || a.title || E'\n%');
insert into public.audit_logs(action,performed_by,target_id,resource,details)
select 'MIGRATE',c.created_by,c.matter_id,'Legacy advisory request','Migrated advisory request into a read-only case comment (' || c.id::text || ')'
from public.case_comments c where c.is_legacy and c.legacy_label='Legacy advisory request';

alter table public.case_comments enable row level security;
alter table public.case_directives enable row level security;
alter table public.case_directive_assignees enable row level security;
alter table public.case_attachments enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_queue enable row level security;

create policy case_comments_select on public.case_comments for select to authenticated using(public.can_access_matter(matter_id));
create policy case_comments_insert on public.case_comments for insert to authenticated with check(public.can_edit_matter(matter_id) and created_by=auth.uid() and not is_legacy);
create policy case_comments_update on public.case_comments for update to authenticated using(created_by=auth.uid() and not is_legacy and created_at > now()-interval '15 minutes' and public.can_edit_matter(matter_id)) with check(created_by=auth.uid() and not is_legacy and public.can_edit_matter(matter_id));
create policy case_comments_no_delete on public.case_comments for delete to authenticated using(false);
create policy case_directives_select on public.case_directives for select to authenticated using(public.can_access_matter(matter_id));
create policy case_directives_insert on public.case_directives for insert to authenticated with check(public.can_access_matter(matter_id) and public.current_profile_role() in ('operations_manager','managing_partner') and issued_by=auth.uid());
create policy case_directives_update on public.case_directives for update to authenticated using(public.can_access_matter(matter_id) and (issued_by=auth.uid() or public.current_profile_role() in ('operations_manager','managing_partner') or exists(select 1 from public.case_directive_assignees da where da.directive_id=id and da.user_id=auth.uid()))) with check(public.can_access_matter(matter_id));
create policy case_directives_no_delete on public.case_directives for delete to authenticated using(false);
create policy directive_assignees_select on public.case_directive_assignees for select to authenticated using(exists(select 1 from public.case_directives d where d.id=directive_id and public.can_access_matter(d.matter_id)));
create policy directive_assignees_manage on public.case_directive_assignees for all to authenticated using(public.current_profile_role() in ('operations_manager','managing_partner') and exists(select 1 from public.case_directives d where d.id=directive_id and public.can_access_matter(d.matter_id))) with check(public.current_profile_role() in ('operations_manager','managing_partner') and exists(select 1 from public.case_directives d where d.id=directive_id and public.can_access_matter(d.matter_id)));
create policy case_attachments_select on public.case_attachments for select to authenticated using(public.can_access_matter(matter_id));
create policy case_attachments_insert on public.case_attachments for insert to authenticated with check(public.can_edit_matter(matter_id) and uploaded_by=auth.uid());
create policy case_attachments_no_delete on public.case_attachments for delete to authenticated using(false);
create policy notification_preferences_own on public.notification_preferences for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy notification_queue_own_read on public.notification_queue for select to authenticated using(user_id=auth.uid());

create or replace function public.issue_case_directive(
  target_matter uuid, directive_title text, directive_instructions text, directive_priority text,
  directive_due_at timestamptz, assignee_ids uuid[]
) returns uuid language plpgsql security invoker set search_path=public as $$
declare new_directive uuid; assigned_user uuid;
begin
  if public.current_profile_role() not in ('operations_manager','managing_partner') then raise exception 'Only administrators may issue directives'; end if;
  if not public.can_access_matter(target_matter) then raise exception 'Case is not accessible'; end if;
  if coalesce(cardinality(assignee_ids),0)=0 then raise exception 'At least one assignee is required'; end if;
  if exists (
    select 1 from unnest(assignee_ids) requested(id)
    left join public.profiles p on p.id=requested.id and p.status='approved'
    where p.id is null or not (
      p.role in ('operations_manager','managing_partner')
      or exists(select 1 from public.matters m join public.clients c on c.id=m.client_id where m.id=target_matter and c.assigned_to=p.id)
    )
  ) then raise exception 'Every assignee must be approved and have access to the case'; end if;
  insert into public.case_directives(matter_id,title,instructions,priority,due_at,issued_by)
    values(target_matter,btrim(directive_title),btrim(directive_instructions),directive_priority,directive_due_at,auth.uid()) returning id into new_directive;
  for assigned_user in select distinct unnest(assignee_ids) loop
    insert into public.case_directive_assignees(directive_id,user_id) values(new_directive,assigned_user);
  end loop;
  return new_directive;
end; $$;
revoke all on function public.issue_case_directive(uuid,text,text,text,timestamptz,uuid[]) from public,anon;
grant execute on function public.issue_case_directive(uuid,text,text,text,timestamptz,uuid[]) to authenticated;

create or replace function public.case_thread_recipients(target_case uuid)
returns table(user_id uuid) language sql stable security definer set search_path=public as $$
  select distinct p.id from public.profiles p
  where p.status='approved' and (
    p.role in ('operations_manager','managing_partner')
    or exists(select 1 from public.matters m join public.clients c on c.id=m.client_id where m.id=target_case and c.assigned_to=p.id)
  )
$$;
revoke all on function public.case_thread_recipients(uuid) from public,anon,authenticated;

create or replace function public.notify_user(target_user uuid, event_name text, target_matter uuid, event_data jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path=public as $$
declare queue_id uuid;
begin
  if target_user is null or target_matter is null then return null; end if;
  insert into public.notification_queue(user_id,event_type,matter_id,payload)
    values(target_user,event_name,target_matter,coalesce(event_data,'{}'::jsonb)) returning id into queue_id;
  return queue_id;
end;
$$;
revoke all on function public.notify_user(uuid,text,uuid,jsonb) from public,anon,authenticated;

create or replace function public.audit_case_thread_event()
returns trigger language plpgsql security definer set search_path=public as $$
declare target_matter uuid; event_name text; actor uuid;
begin
  target_matter := coalesce(new.matter_id,old.matter_id);
  actor := auth.uid();
  event_name := tg_table_name || '_' || lower(tg_op);
  insert into public.audit_logs(action,performed_by,target_id,resource,details)
    values(upper(tg_op),coalesce(actor,case when tg_table_name='case_comments' then new.created_by when tg_table_name='case_directives' then new.issued_by else new.uploaded_by end),target_matter,'Case ' || tg_table_name,
      case tg_table_name
        when 'case_comments' then case when tg_op='INSERT' then 'Comment created ' || new.id::text else 'Comment edited ' || new.id::text end
        when 'case_directives' then case when tg_op='INSERT' then 'Directive issued ' || new.id::text || ': ' || new.title || '; priority=' || new.priority || '; due=' || coalesce(new.due_at::text,'none') else 'Directive status changed from ' || old.status || ' to ' || new.status || coalesce('; reason=' || new.unable_reason,'') end
        else 'Document uploaded: ' || new.name || ' (' || new.mime_type || ', ' || new.size_bytes::text || ' bytes)'
      end);
  if tg_op='INSERT' and tg_table_name='case_comments' then
    insert into public.notification_queue(user_id,event_type,matter_id,payload)
      select r.user_id,'comment',target_matter,jsonb_build_object('comment_id',new.id)
      from public.case_thread_recipients(target_matter) r where r.user_id<>coalesce(new.created_by,actor);
  elsif tg_op='INSERT' and tg_table_name='case_directives' then
    insert into public.notification_queue(user_id,event_type,matter_id,payload)
      select da.user_id,'directive_issued',target_matter,jsonb_build_object('directive_id',new.id)
      from public.case_directive_assignees da where da.directive_id=new.id;
  elsif tg_op='UPDATE' and tg_table_name='case_directives' and new.status is distinct from old.status then
    insert into public.notification_queue(user_id,event_type,matter_id,payload)
      select da.user_id,case new.status when 'acknowledged' then 'directive_acknowledged' when 'completed' then 'directive_completed' else 'directive_status_changed' end,target_matter,jsonb_build_object('directive_id',new.id)
      from public.case_directive_assignees da where da.directive_id=new.id;
  end if;
  return new;
end; $$;
create trigger audit_case_comments after insert or update on public.case_comments for each row execute function public.audit_case_thread_event();
create trigger audit_case_directives after insert or update on public.case_directives for each row execute function public.audit_case_thread_event();
create trigger audit_case_attachments after insert on public.case_attachments for each row execute function public.audit_case_thread_event();
create or replace function public.notify_directive_assignee()
returns trigger language plpgsql security definer set search_path=public as $$
declare target_matter uuid;
begin
  select matter_id into target_matter from public.case_directives where id=new.directive_id;
  insert into public.notification_queue(user_id,event_type,matter_id,payload)
    values(new.user_id,'directive_issued',target_matter,jsonb_build_object('directive_id',new.directive_id));
  insert into public.audit_logs(action,performed_by,target_id,resource,details)
    values('ASSIGNED',auth.uid(),target_matter,'Case directive','Directive assigned to user ' || new.user_id::text);
  return new;
end; $$;
create trigger notify_directive_assignee_insert after insert on public.case_directive_assignees for each row execute function public.notify_directive_assignee();

create or replace function public.guard_case_directive_update()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if public.current_profile_role() not in ('operations_manager','managing_partner') then
    if not exists(select 1 from public.case_directive_assignees where directive_id=old.id and user_id=auth.uid()) then
      raise exception 'Only directive assignees may update its status';
    end if;
    if new.title is distinct from old.title or new.instructions is distinct from old.instructions or new.priority is distinct from old.priority or new.due_at is distinct from old.due_at or new.issued_by is distinct from old.issued_by then
      raise exception 'Only administrators may edit directive details';
    end if;
    if not (
      (old.status='issued' and new.status='acknowledged') or
      (old.status='acknowledged' and new.status in ('in_progress','completed','unable_to_comply')) or
      (old.status='in_progress' and new.status in ('completed','unable_to_comply'))
    ) then raise exception 'Invalid directive transition'; end if;
  end if;
  return new;
end; $$;
create trigger guard_case_directive_update before update on public.case_directives for each row execute function public.guard_case_directive_update();

create or replace function public.guard_case_attachment_parent()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.comment_id is not null and not exists(select 1 from public.case_comments c where c.id=new.comment_id and c.matter_id=new.matter_id) then raise exception 'Comment must belong to the attached case'; end if;
  if new.directive_id is not null and not exists(select 1 from public.case_directives d where d.id=new.directive_id and d.matter_id=new.matter_id) then raise exception 'Directive must belong to the attached case'; end if;
  return new;
end; $$;
create trigger guard_case_attachment_parent before insert on public.case_attachments for each row execute function public.guard_case_attachment_parent();

create or replace function public.queue_attachment_notifications()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.notification_queue(user_id,event_type,matter_id,payload)
    select distinct recipient,'document_uploaded',new.matter_id,jsonb_build_object('attachment_id',new.id)
    from public.case_thread_recipients(new.matter_id) recipients
    where recipient is not null and recipient<>coalesce(new.uploaded_by,auth.uid());
  return new;
end; $$;
create trigger queue_attachment_notifications after insert on public.case_attachments for each row execute function public.queue_attachment_notifications();

create or replace function public.queue_case_assignment()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.assigned_to is not null and (tg_op='INSERT' or new.assigned_to is distinct from old.assigned_to) then
    perform public.notify_user(new.assigned_to,case when tg_op='INSERT' then 'case_assigned' else 'case_reassigned' end,new.id,'{}'::jsonb);
    insert into public.audit_logs(action,performed_by,target_id,resource,details) values(case when tg_op='INSERT' then 'ASSIGN' else 'REASSIGN' end,auth.uid(),new.id,'Case assignment',case when tg_op='INSERT' then 'Case assigned' else 'Case reassigned' end);
  end if;
  return new;
end; $$;
create trigger queue_case_assignment after insert or update of assigned_to on public.matters for each row execute function public.queue_case_assignment();

create or replace function public.queue_additional_case_assignee()
returns trigger language plpgsql security definer set search_path=public as $$
declare primary_user uuid;
begin
  select assigned_to into primary_user from public.matters where id=new.matter_id;
  if new.user_id is distinct from primary_user then
    perform public.notify_user(new.user_id,'case_assigned',new.matter_id,'{}'::jsonb);
    insert into public.audit_logs(action,performed_by,target_id,resource,details) values('ASSIGN',coalesce(new.granted_by,auth.uid()),new.matter_id,'Case assignment','Case assigned to user ' || new.user_id::text);
  end if;
  return new;
end; $$;
create trigger queue_additional_case_assignee after insert on public.matter_access for each row execute function public.queue_additional_case_assignee();

create or replace function public.queue_task_assignment()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.assigned_to is not null and (tg_op='INSERT' or new.assigned_to is distinct from old.assigned_to) then
    perform public.notify_user(new.assigned_to,'task_assigned',new.matter_id,jsonb_build_object('task_id',new.id));
    insert into public.audit_logs(action,performed_by,target_id,resource,details) values(case when tg_op='INSERT' then 'ASSIGN' else 'REASSIGN' end,auth.uid(),new.matter_id,'Case task assignment','Task assigned or reassigned');
  end if;
  return new;
end; $$;
create trigger queue_task_assignment after insert or update of assigned_to on public.matter_tasks for each row execute function public.queue_task_assignment();

create or replace function public.queue_comment_mentions()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.notification_queue(user_id,event_type,matter_id,payload)
  select p.id,'mention',new.matter_id,jsonb_build_object('comment_id',new.id)
  from public.profiles p
  where p.status='approved' and p.id<>coalesce(new.created_by,auth.uid())
    and (new.content ilike '%' || p.email || '%' or new.content ilike '%@' || p.full_name || '%');
  return new;
end; $$;
create trigger queue_comment_mentions after insert on public.case_comments for each row execute function public.queue_comment_mentions();

create or replace function public.queue_due_work_notifications()
returns void language plpgsql security definer set search_path=public as $$
begin
  insert into public.notification_queue(user_id,event_type,matter_id,payload)
  select t.assigned_to,case when t.due_date<current_date then 'task_overdue' else 'task_due_soon' end,t.matter_id,jsonb_build_object('task_id',t.id)
  from public.matter_tasks t where t.deleted_at is null and t.status<>'completed' and t.assigned_to is not null
    and (t.due_date < current_date or t.due_date between current_date and current_date+1)
    and not exists(select 1 from public.notification_queue q where q.user_id=t.assigned_to and q.event_type in ('task_due_soon','task_overdue') and q.payload->>'task_id'=t.id::text and q.created_at::date=current_date);
  insert into public.notification_queue(user_id,event_type,matter_id,payload)
  select da.user_id,'directive_overdue',d.matter_id,jsonb_build_object('directive_id',d.id)
  from public.case_directives d join public.case_directive_assignees da on da.directive_id=d.id
  where d.due_at<now() and d.status not in ('completed','unable_to_comply')
    and not exists(select 1 from public.notification_queue q where q.user_id=da.user_id and q.event_type='directive_overdue' and q.payload->>'directive_id'=d.id::text and q.created_at::date=current_date);
end; $$;
revoke all on function public.queue_due_work_notifications() from public,anon,authenticated;
grant execute on function public.queue_due_work_notifications() to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('lexora-case-files','lexora-case-files',false,20971520,array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;
create policy case_files_read on storage.objects for select to authenticated using(bucket_id='lexora-case-files' and exists(select 1 from public.case_attachments a where a.storage_path=name and public.can_access_matter(a.matter_id)));
create policy case_files_insert on storage.objects for insert to authenticated with check(bucket_id='lexora-case-files' and split_part(name,'/',1)=auth.uid()::text and exists(select 1 from public.matters m where m.id::text=split_part(name,'/',2) and public.can_edit_matter(m.id)));

commit;
