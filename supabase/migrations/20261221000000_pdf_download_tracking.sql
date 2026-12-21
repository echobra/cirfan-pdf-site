-- supabase/migrations/20261221000000_pdf_download_tracking.sql
-- Download tracking, expiring access, disputes, updated_at trigger and RLS lockdown
-- for public.pdf_purchases. Safe to run once on the existing table.

begin;

-- 1. Download tracking + access window ---------------------------------------
alter table public.pdf_purchases
  add column if not exists first_downloaded_at timestamptz,
  add column if not exists last_downloaded_at  timestamptz,
  add column if not exists download_count      integer not null default 0,
  add column if not exists download_limit      integer not null default 5,
  add column if not exists download_expires_at timestamptz;

-- Derived flag so it can never disagree with the timestamp.
-- false = never downloaded, true = at least one full file response was sent.
alter table public.pdf_purchases
  add column if not exists user_downloaded boolean
  generated always as (first_downloaded_at is not null) stored;

alter table public.pdf_purchases
  drop constraint if exists pdf_purchases_download_count_check,
  add constraint pdf_purchases_download_count_check
    check (download_count >= 0 and download_count <= download_limit),
  drop constraint if exists pdf_purchases_download_limit_check,
  add constraint pdf_purchases_download_limit_check
    check (download_limit between 1 and 100);

-- 2. Add 'disputed' so chargebacks revoke access --------------------------------
alter table public.pdf_purchases
  drop constraint if exists pdf_purchases_payment_status_check,
  add constraint pdf_purchases_payment_status_check check (
    payment_status = any (array[
      'pending'::text, 'paid'::text, 'expired'::text,
      'failed'::text, 'refunded'::text, 'disputed'::text
    ])
  );

-- Paid rows must have an access window.
alter table public.pdf_purchases
  drop constraint if exists pdf_purchases_paid_has_window_check;

-- Existing buyers get a fresh window starting now (instead of being locked out).
update public.pdf_purchases
   set download_expires_at = now() + interval '7 days'
 where payment_status = 'paid'
   and download_expires_at is null;

alter table public.pdf_purchases
  add constraint pdf_purchases_paid_has_window_check
    check (payment_status <> 'paid' or download_expires_at is not null);

create index if not exists pdf_purchases_customer_email_idx
  on public.pdf_purchases (lower(customer_email));

-- 3. updated_at maintained by the database -----------------------------------
create or replace function public.pdf_purchases_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists pdf_purchases_set_updated_at on public.pdf_purchases;
create trigger pdf_purchases_set_updated_at
  before update on public.pdf_purchases
  for each row execute function public.pdf_purchases_set_updated_at();

-- 4. Atomic download claim -----------------------------------------------------
-- Increments the counter only if the purchase is paid, inside its window and
-- under its limit. Concurrent requests cannot exceed the limit.
create or replace function public.claim_pdf_download(p_session_id text)
returns table (
  purchase_id       uuid,
  downloads_used    integer,
  downloads_allowed integer,
  expires_at        timestamptz
)
language sql
security invoker
set search_path = ''
as $$
  update public.pdf_purchases as p
     set download_count      = p.download_count + 1,
         first_downloaded_at = coalesce(p.first_downloaded_at, now()),
         last_downloaded_at  = now()
   where p.stripe_checkout_session_id = p_session_id
     and p.payment_status = 'paid'
     and p.download_expires_at > now()
     and p.download_count < p.download_limit
  returning p.id, p.download_count, p.download_limit, p.download_expires_at;
$$;

revoke all on function public.claim_pdf_download(text) from public, anon, authenticated;
grant execute on function public.claim_pdf_download(text) to service_role;

-- 5. Lock the table to the server (service role bypasses RLS) -----------------
alter table public.pdf_purchases enable row level security;
revoke all on table public.pdf_purchases from anon, authenticated;

commit;
