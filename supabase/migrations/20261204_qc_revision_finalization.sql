-- Enforce QC revision finalization in the database as well as the UI.
-- Apply this migration to the connected Supabase project.

create or replace function public.qcx_guard_approved_pdf_revision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  select latest_status into v_status
  from public.qc_pdfs
  where id = new.pdf_id
  for update;

  if v_status = 'approved' then
    raise exception 'This PDF is already approved. Uploading another revision is not allowed.';
  end if;
  return new;
end;
$$;

drop trigger if exists qcx_guard_approved_pdf_revision_trg on public.qc_pdf_revisions;
create trigger qcx_guard_approved_pdf_revision_trg
before insert on public.qc_pdf_revisions
for each row execute function public.qcx_guard_approved_pdf_revision();

create or replace function public.qcx_guard_finalized_qc_review()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and old.status <> 'draft' then
    raise exception 'This revision has a finalized QC decision and cannot be edited. Upload a new revision after rework.';
  end if;

  if tg_op = 'INSERT' and new.status not in ('draft', 'submitted', 'rework_requested', 'approved') then
    raise exception 'Invalid QC review status.';
  end if;

  return new;
end;
$$;

drop trigger if exists qcx_guard_finalized_qc_review_trg on public.qc_pdf_reviews;
create trigger qcx_guard_finalized_qc_review_trg
before update on public.qc_pdf_reviews
for each row execute function public.qcx_guard_finalized_qc_review();
