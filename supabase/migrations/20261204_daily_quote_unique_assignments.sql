-- Keep today's assigned quote distinct across employees, including simultaneous logins.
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
  if auth.uid() is null or not public.daily_quotes_is_employee() then
    raise exception 'Only an active employee can receive a daily quote.' using errcode = '42501';
  end if;
  if p_quote_id is null or trim(p_quote_id) = '' or p_quote_text is null or trim(p_quote_text) = ''
     or p_author is null or trim(p_author) = '' or p_source is null or trim(p_source) = '' or p_quote_date is null then
    raise exception 'Quote details are incomplete.' using errcode = '22023';
  end if;

  -- Serialize the day's assignments and return the same row for repeated logins.
  perform pg_advisory_xact_lock(hashtext('daily_employee_quotes'), hashtext(p_quote_date::text));
  select * into v_quote from public.daily_employee_quotes
  where employee_id = auth.uid() and quote_date = p_quote_date;
  if found then return v_quote; end if;

  if exists (
    select 1 from public.daily_employee_quotes
    where quote_date = p_quote_date and quote_id = trim(p_quote_id)
  ) then
    raise exception 'QUOTE_ALREADY_USED' using errcode = 'P0001';
  end if;

  insert into public.daily_employee_quotes(employee_id, quote_date, quote_id, quote_text, author, source)
  values (auth.uid(), p_quote_date, trim(p_quote_id), trim(p_quote_text), trim(p_author), trim(p_source))
  on conflict (employee_id, quote_date) do nothing
  returning * into v_quote;

  if not found then
    select * into v_quote from public.daily_employee_quotes
    where employee_id = auth.uid() and quote_date = p_quote_date;
  end if;
  return v_quote;
end;
$$;
revoke all on function public.daily_quote_assign(text, text, text, text, date) from public, anon;
grant execute on function public.daily_quote_assign(text, text, text, text, date) to authenticated;
