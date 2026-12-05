-- Notify active Admins when a Client successfully submits a project request.
-- Running in an AFTER INSERT trigger keeps the notification atomic with the submission.
create or replace function public.notify_admins_client_project_submission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client_name text;
  v_submitted_at text;
begin
  -- Client edits and non-client inserts must not create new-submission alerts.
  if coalesce(new.status, '') <> 'submitted' then
    return new;
  end if;

  select nullif(btrim(full_name), '')
    into v_client_name
    from public.profiles
   where id = new.created_by
     and role::text = 'client';

  if not found then
    return new;
  end if;

  v_client_name := coalesce(v_client_name, 'A client');
  v_submitted_at := to_char(new.created_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM');

  insert into public.work_notifications
    (recipient_id, type, title, message, is_urgent, dedupe_key)
  select
    admin.id,
    'client_project_submission',
    'New Project Submission',
    format('%s has submitted a new project request: %s. Project Name: %s · Client Name: %s · Submitted: %s · Status: Submitted',
      v_client_name, new.name, new.name, v_client_name, v_submitted_at),
    false,
    'client-project-submission:' || new.id::text || ':' || admin.id::text
  from public.profiles admin
  where admin.role::text = 'admin'
    and coalesce(admin.is_active, true)
  on conflict (dedupe_key) do nothing;

  return new;
end;
$$;

revoke all on function public.notify_admins_client_project_submission() from public, anon, authenticated;

drop trigger if exists client_project_submission_admin_notification on public.client_project_requests;
create trigger client_project_submission_admin_notification
after insert on public.client_project_requests
for each row
execute function public.notify_admins_client_project_submission();
