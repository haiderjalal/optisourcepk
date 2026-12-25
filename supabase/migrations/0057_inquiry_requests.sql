-- ============================================================================
-- Trade inquiries sent from an offline device: duplicate protection.
--
-- A visitor's browser keeps an inquiry it could not send and retries it later.
-- Each attempt carries the same client-made request id. The first claim stores
-- the reference; a repeat claim gets that reference back, so the inquiry is
-- emailed once even if the response was lost and the browser sent it again.
--
-- Only the request id and the reference are stored: no name, phone or email.
-- Visitors have no account, so the table is reachable only through the claim
-- function below, which anonymous requests may call.
-- ============================================================================

create table public.inquiry_requests (
  request_id  uuid primary key,
  reference   text not null check (length(reference) <= 40),
  created_at  timestamptz not null default now()
);

alter table public.inquiry_requests enable row level security;
revoke all on public.inquiry_requests from public, anon, authenticated;

-- Returns the reference stored for this request. Inserts it if the request is new.
-- Callers compare the result with the reference they generated: a different value
-- means the request was already received and must not be emailed again.
create function public.claim_inquiry_request(p_request uuid, p_reference text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_reference text;
begin
  insert into public.inquiry_requests (request_id, reference)
  values (p_request, p_reference)
  on conflict (request_id) do nothing;

  select reference into v_reference
    from public.inquiry_requests
   where request_id = p_request;
  return v_reference;
end $$;

revoke execute on function public.claim_inquiry_request(uuid, text) from public;
grant execute on function public.claim_inquiry_request(uuid, text) to anon, authenticated;
