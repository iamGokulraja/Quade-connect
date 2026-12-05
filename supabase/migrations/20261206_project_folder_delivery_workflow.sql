-- Folder based project delivery and client review, embedded in the existing project workspace.
-- Safe to run more than once.

create table if not exists public.project_deliveries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  drawing_id uuid not null references public.qc_drawings(id) on delete cascade,
  folder_name text not null default '',
  status text not null default 'submitted_to_pm'
    check (status in ('submitted_to_pm','pm_rework_requested','client_rework_requested','submitted_to_client','client_approved')),
  submitted_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (project_id, drawing_id)
);
alter table public.project_deliveries add column if not exists folder_name text not null default '';
create index if not exists project_deliveries_project_idx on public.project_deliveries(project_id, updated_at desc);

create table if not exists public.project_delivery_files (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.project_deliveries(id) on delete cascade,
  pdf_id uuid not null references public.qc_pdfs(id) on delete cascade,
  revision_id uuid not null references public.qc_pdf_revisions(id) on delete cascade,
  file_name text not null,
  revision_code text not null,
  storage_path text not null,
  page_count integer not null,
  is_current boolean not null default true,
  created_at timestamptz not null default now(),
  unique(delivery_id, revision_id)
);
alter table public.project_delivery_files add column if not exists is_current boolean not null default true;
create index if not exists project_delivery_files_delivery_idx on public.project_delivery_files(delivery_id, created_at desc);

create table if not exists public.project_delivery_events (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.project_deliveries(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists project_delivery_events_delivery_idx on public.project_delivery_events(delivery_id, created_at desc);

create or replace function public.project_delivery_can_access(p_project_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.qc_can_access_project(p_project_id)
    or exists (
      select 1 from public.projects p
      join public.client_project_requests r on r.id = p.source_request_id
      where p.id = p_project_id and r.created_by = auth.uid()
    );
$$;

alter table public.project_deliveries enable row level security;
alter table public.project_delivery_files enable row level security;
alter table public.project_delivery_events enable row level security;

drop policy if exists project_deliveries_read on public.project_deliveries;
create policy project_deliveries_read on public.project_deliveries for select to authenticated
using (public.project_delivery_can_access(project_id));
drop policy if exists project_delivery_files_read on public.project_delivery_files;
create policy project_delivery_files_read on public.project_delivery_files for select to authenticated
using (exists (
  select 1 from public.project_deliveries d
  where d.id = delivery_id and public.project_delivery_can_access(d.project_id)
));
drop policy if exists project_delivery_events_read on public.project_delivery_events;
create policy project_delivery_events_read on public.project_delivery_events for select to authenticated
using (exists (
  select 1 from public.project_deliveries d
  where d.id = delivery_id and public.project_delivery_can_access(d.project_id)
));

create or replace function public.project_delivery_transition(
  p_project_id uuid,
  p_drawing_id uuid,
  p_action text,
  p_note text default null
) returns public.project_deliveries
language plpgsql security definer set search_path = public as $$
declare
  actor public.profiles%rowtype;
  proj public.projects%rowtype;
  req public.client_project_requests%rowtype;
  delivery public.project_deliveries%rowtype;
  v_folder_name text;
  next_status text;
  event_title text;
  event_message text;
  recipient uuid;
  file_count integer;
  total_count integer;
begin
  select * into actor from public.profiles where id = auth.uid() and coalesce(is_active, true);
  if actor.id is null then raise exception 'Your account is not active.'; end if;
  select * into proj from public.projects where id = p_project_id;
  if proj.id is null then raise exception 'Project not found.'; end if;
  select * into req from public.client_project_requests where id = proj.source_request_id;
  select name into v_folder_name from public.qc_drawings where id = p_drawing_id and project_id = p_project_id;
  if v_folder_name is null then raise exception 'Folder not found in this project.'; end if;
  select * into delivery from public.project_deliveries where project_id = p_project_id and drawing_id = p_drawing_id for update;

  if p_action in ('submit_to_pm','resubmit_to_pm') then
    if actor.role::text <> 'team_lead' or not exists (
      select 1 from public.project_team_assignments a join public.teams t on t.id = a.team_id
      where a.project_id = p_project_id and t.team_lead_id = actor.id
    ) then raise exception 'Only this project’s Team Lead can submit a folder to the Project Manager.'; end if;
    if proj.project_manager_id is null then raise exception 'Assign a Project Manager before submitting this folder.'; end if;
    if p_action = 'submit_to_pm' and delivery.id is not null then raise exception 'This folder already has a delivery record. Use the resubmit action after rework.'; end if;
    if p_action = 'resubmit_to_pm' and (delivery.id is null or delivery.status not in ('pm_rework_requested','client_rework_requested')) then
      raise exception 'This folder is not waiting for Team Lead rework.';
    end if;
    select count(*) into total_count from public.qc_pdfs p
      where p.project_id = p_project_id and p.drawing_id = p_drawing_id;
    select count(*) into file_count from public.qc_pdfs p
      join public.qc_pdf_revisions r on r.id = p.latest_revision_id
      where p.project_id = p_project_id and p.drawing_id = p_drawing_id
        and p.latest_status = 'approved' and r.storage_path is not null;
    if total_count = 0 or file_count <> total_count then raise exception 'Every PDF in the folder must have QC approval and a stored PDF before delivery.'; end if;
    if delivery.id is null then
      insert into public.project_deliveries(project_id,drawing_id,folder_name,status,submitted_by)
      values(p_project_id,p_drawing_id,v_folder_name,'submitted_to_pm',actor.id) returning * into delivery;
    else
      update public.project_deliveries set folder_name=v_folder_name, status='submitted_to_pm', submitted_by=actor.id, updated_at=now()
      where id=delivery.id returning * into delivery;
    end if;
    update public.project_delivery_files set is_current=false where delivery_id=delivery.id;
    insert into public.project_delivery_files(delivery_id,pdf_id,revision_id,file_name,revision_code,storage_path,page_count,is_current)
    select delivery.id,p.id,r.id,p.file_name,r.revision_code,r.storage_path,r.page_count,true
      from public.qc_pdfs p join public.qc_pdf_revisions r on r.id=p.latest_revision_id
      where p.project_id=p_project_id and p.drawing_id=p_drawing_id and p.latest_status='approved' and r.storage_path is not null
    on conflict(delivery_id,revision_id) do update set is_current=true, created_at=now();
    insert into public.project_delivery_events(delivery_id,actor_id,action,note) values(delivery.id,actor.id,p_action,nullif(btrim(p_note),''));
    event_title := 'Folder submitted for PM review';
    event_message := v_folder_name || ' is ready for review in ' || proj.name || '.';
    insert into public.work_notifications(recipient_id,type,title,message,project_id,dedupe_key)
    values(proj.project_manager_id,'project_delivery_submitted',event_title,event_message,p_project_id,'delivery:'||delivery.id||':'||gen_random_uuid());
    if req.created_by is not null then
      insert into public.work_notifications(recipient_id,type,title,message,project_id,dedupe_key)
      values(req.created_by,'project_delivery_submitted','Project folder in internal review',v_folder_name || ' has been submitted to the Project Manager for review in ' || proj.name || '.',p_project_id,'delivery:'||delivery.id||':'||gen_random_uuid());
    end if;
    return delivery;
  elsif p_action = 'send_to_tl' or p_action = 'pm_rework' then
    if actor.role::text <> 'project_manager' or proj.project_manager_id <> actor.id then raise exception 'Only the assigned Project Manager can review this folder.'; end if;
    if delivery.id is null or delivery.status not in ('submitted_to_pm','client_rework_requested') then raise exception 'This folder is not waiting for PM review.'; end if;
    update public.project_deliveries set status='pm_rework_requested', updated_at=now() where id=delivery.id returning * into delivery;
    insert into public.project_delivery_events(delivery_id,actor_id,action,note) values(delivery.id,actor.id,'pm_rework',nullif(btrim(p_note),''));
    event_title := 'Folder returned for rework'; event_message := v_folder_name || ' needs updates in ' || proj.name || '.';
    for recipient in select distinct t.team_lead_id from public.project_team_assignments a join public.teams t on t.id=a.team_id where a.project_id=p_project_id and t.team_lead_id is not null loop
      insert into public.work_notifications(recipient_id,type,title,message,project_id,dedupe_key)
      values(recipient,'project_delivery_rework',event_title,event_message,p_project_id,'delivery:'||delivery.id||':'||gen_random_uuid());
    end loop;
    if req.created_by is not null then
      insert into public.work_notifications(recipient_id,type,title,message,project_id,dedupe_key)
      values(req.created_by,'project_delivery_rework','Project folder needs updates',v_folder_name || ' was returned to the Team Lead for changes in ' || proj.name || '.',p_project_id,'delivery:'||delivery.id||':'||gen_random_uuid());
    end if;
    return delivery;
  elsif p_action = 'submit_to_client' then
    if actor.role::text <> 'project_manager' or proj.project_manager_id <> actor.id then raise exception 'Only the assigned Project Manager can submit this folder to the client.'; end if;
    if delivery.id is null or delivery.status not in ('submitted_to_pm','client_rework_requested') then raise exception 'This folder is not ready for client submission.'; end if;
    if req.created_by is null then raise exception 'This project is not linked to a client account.'; end if;
    select count(*) into total_count from public.qc_pdfs p where p.project_id=p_project_id and p.drawing_id=p_drawing_id;
    select count(*) into file_count from public.project_delivery_files f where f.delivery_id=delivery.id and f.is_current;
    if total_count=0 or file_count<>total_count
      or exists (select 1 from public.qc_pdfs p where p.project_id=p_project_id and p.drawing_id=p_drawing_id and p.latest_status <> 'approved') then
      raise exception 'Every PDF in the folder must have current QC approval before client submission.';
    end if;
    update public.project_deliveries set status='submitted_to_client', updated_at=now() where id=delivery.id returning * into delivery;
    insert into public.project_delivery_events(delivery_id,actor_id,action,note) values(delivery.id,actor.id,'submit_to_client',nullif(btrim(p_note),''));
    insert into public.work_notifications(recipient_id,type,title,message,project_id,dedupe_key)
    values(req.created_by,'project_delivery_submitted', 'New project folder ready to review', v_folder_name || ' is ready for your review in ' || proj.name || '.',p_project_id,'delivery:'||delivery.id||':'||gen_random_uuid());
    return delivery;
  elsif p_action in ('client_rework','client_approve') then
    if actor.role::text <> 'client' or req.created_by <> actor.id then raise exception 'Only the client who owns this project can review this folder.'; end if;
    if delivery.id is null or delivery.status <> 'submitted_to_client' then raise exception 'This folder is not waiting for client review.'; end if;
    next_status := case when p_action='client_approve' then 'client_approved' else 'client_rework_requested' end;
    update public.project_deliveries set status=next_status, updated_at=now() where id=delivery.id returning * into delivery;
    insert into public.project_delivery_events(delivery_id,actor_id,action,note) values(delivery.id,actor.id,p_action,nullif(btrim(p_note),''));
    if proj.project_manager_id is not null then
      event_title := case when p_action='client_approve' then 'Client approved a project folder' else 'Client requested folder changes' end;
      event_message := v_folder_name || case when p_action='client_approve' then ' was approved by the client in ' else ' needs changes after client review in ' end || proj.name || '.';
      insert into public.work_notifications(recipient_id,type,title,message,project_id,dedupe_key)
      values(proj.project_manager_id,'project_delivery_client_review',event_title,event_message,p_project_id,'delivery:'||delivery.id||':'||gen_random_uuid());
    end if;
    if p_action='client_approve' then
      for recipient in select distinct t.team_lead_id from public.project_team_assignments a join public.teams t on t.id=a.team_id where a.project_id=p_project_id and t.team_lead_id is not null loop
        insert into public.work_notifications(recipient_id,type,title,message,project_id,dedupe_key)
        values(recipient,'project_delivery_client_review','Client approved a project folder',v_folder_name || ' was approved by the client in ' || proj.name || '.',p_project_id,'delivery:'||delivery.id||':'||gen_random_uuid());
      end loop;
    end if;
    return delivery;
  end if;
  raise exception 'Unsupported delivery action.';
end $$;

revoke all on function public.project_delivery_transition(uuid,uuid,text,text) from public, anon;
grant execute on function public.project_delivery_transition(uuid,uuid,text,text) to authenticated;
grant select on public.project_deliveries, public.project_delivery_files, public.project_delivery_events to authenticated;

create or replace function public.project_delivery_can_access_storage(p_storage_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.project_delivery_files f
    join public.project_deliveries d on d.id=f.delivery_id
    join public.projects p on p.id=d.project_id
    join public.client_project_requests c on c.id=p.source_request_id
    where f.storage_path=p_storage_path and f.is_current and c.created_by=auth.uid()
      and d.status in ('submitted_to_client','client_rework_requested','client_approved')
  );
$$;
revoke all on function public.project_delivery_can_access_storage(text) from public, anon;
grant execute on function public.project_delivery_can_access_storage(text) to authenticated;

drop policy if exists qc_pdfs_client_delivery_select on storage.objects;
create policy qc_pdfs_client_delivery_select on storage.objects for select to authenticated
using (bucket_id='qc-pdfs' and public.project_delivery_can_access_storage(name));

-- Include delivery notifications in the existing real-time notification feed.
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='project_deliveries') then
      alter publication supabase_realtime add table public.project_deliveries;
    end if;
  end if;
end $$;
