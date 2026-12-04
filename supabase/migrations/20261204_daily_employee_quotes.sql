-- One persistent quote per active user and application day. Safe to apply once.
create table if not exists public.daily_employee_quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  quote_date date not null,
  quote_id text not null,
  quote_text text not null check (length(trim(quote_text)) > 0),
  author text not null check (length(trim(author)) > 0),
  source text not null check (length(trim(source)) > 0),
  liked boolean not null default false,
  dismissed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, quote_date)
);

create index if not exists daily_employee_quotes_recent_idx
  on public.daily_employee_quotes(user_id, quote_date desc);

alter table public.daily_employee_quotes enable row level security;
revoke all on public.daily_employee_quotes from anon, authenticated;
grant select on public.daily_employee_quotes to authenticated;

create or replace function public.daily_quotes_is_active_user()
returns boolean
language sql stable security definer
set search_path = public
set row_security = off
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and coalesce(is_active, true)
  );
$$;
revoke all on function public.daily_quotes_is_active_user() from public, anon;
grant execute on function public.daily_quotes_is_active_user() to authenticated;

drop policy if exists daily_employee_quotes_read_own on public.daily_employee_quotes;
create policy daily_employee_quotes_read_own on public.daily_employee_quotes
for select to authenticated
using (user_id = auth.uid() and public.daily_quotes_is_active_user());

create or replace function public.daily_quote_assign(
  p_quote_id text,
  p_quote_text text,
  p_author text,
  p_source text,
  p_quote_date date
) returns public.daily_employee_quotes
language plpgsql security definer
set search_path = public
set row_security = off
as $$
declare
  v_quote public.daily_employee_quotes%rowtype;
begin
  if auth.uid() is null or not public.daily_quotes_is_active_user() then
    raise exception 'Only an active signed-in user can receive a daily quote.' using errcode = '42501';
  end if;
  if p_quote_id is null or trim(p_quote_id) = '' or p_quote_text is null or trim(p_quote_text) = ''
     or p_author is null or trim(p_author) = '' or p_source is null or trim(p_source) = '' or p_quote_date is null then
    raise exception 'Quote details are incomplete.' using errcode = '22023';
  end if;

  -- Serialize assignments for the same day so each employee receives a different quote.
  perform pg_advisory_xact_lock(hashtext('daily_employee_quotes'), hashtext(p_quote_date::text));
  select * into v_quote from public.daily_employee_quotes
  where user_id = auth.uid() and quote_date = p_quote_date;
  if found then return v_quote; end if;
  if exists (
    select 1 from public.daily_employee_quotes
    where quote_date = p_quote_date and quote_id = trim(p_quote_id)
  ) then
    raise exception 'QUOTE_ALREADY_USED' using errcode = 'P0001';
  end if;

  insert into public.daily_employee_quotes(user_id, quote_date, quote_id, quote_text, author, source)
  values (auth.uid(), p_quote_date, trim(p_quote_id), trim(p_quote_text), trim(p_author), trim(p_source))
  on conflict (user_id, quote_date) do nothing
  returning * into v_quote;

  if not found then
    select * into v_quote from public.daily_employee_quotes
    where user_id = auth.uid() and quote_date = p_quote_date;
  end if;
  return v_quote;
end;
$$;
revoke all on function public.daily_quote_assign(text, text, text, text, date) from public, anon;
grant execute on function public.daily_quote_assign(text, text, text, text, date) to authenticated;

create or replace function public.daily_quote_set_liked(p_quote_date date, p_liked boolean)
returns public.daily_employee_quotes
language plpgsql security definer
set search_path = public
set row_security = off
as $$
declare
  v_quote public.daily_employee_quotes%rowtype;
begin
  if auth.uid() is null or not public.daily_quotes_is_active_user() then
    raise exception 'Only an active signed-in user can update a daily quote.' using errcode = '42501';
  end if;
  update public.daily_employee_quotes set liked = p_liked
  where user_id = auth.uid() and quote_date = p_quote_date
  returning * into v_quote;
  if not found then
    raise exception 'Daily quote not found.' using errcode = 'P0002';
  end if;
  return v_quote;
end;
$$;
revoke all on function public.daily_quote_set_liked(date, boolean) from public, anon;
grant execute on function public.daily_quote_set_liked(date, boolean) to authenticated;

create or replace function public.daily_quote_set_dismissed(p_quote_date date, p_dismissed boolean)
returns public.daily_employee_quotes
language plpgsql security definer
set search_path = public
set row_security = off
as $$
declare
  v_quote public.daily_employee_quotes%rowtype;
begin
  if auth.uid() is null or not public.daily_quotes_is_active_user() then
    raise exception 'Only an active signed-in user can dismiss a daily quote.' using errcode = '42501';
  end if;
  update public.daily_employee_quotes
  set dismissed_at = case when p_dismissed then coalesce(dismissed_at, now()) else null end
  where user_id = auth.uid() and quote_date = p_quote_date
  returning * into v_quote;
  if not found then
    raise exception 'Daily quote not found.' using errcode = 'P0002';
  end if;
  return v_quote;
end;
$$;
revoke all on function public.daily_quote_set_dismissed(date, boolean) from public, anon;
grant execute on function public.daily_quote_set_dismissed(date, boolean) to authenticated;
