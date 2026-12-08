-- WhatsApp from the admin panel (owner 6 Dec 2026, evening).
--
-- The "Website applications" page gets a "Send WhatsApp" button per applicant and "Send WhatsApp to selected"
-- (up to 50). Both go through the buddy-applications function (action send_whatsapp), which sends the approved
-- template and records EVERY attempt here: who sent it, when, and what Meta answered. The function refuses to send
-- if it cannot write this record first.
--
-- Run once in the website project's SQL editor (fazxqwlaxrahqpojousl). Safe to run again.
-- Needs 20261206000000_buddy_onboarding.sql (the whatsapp_sent_at / whatsapp_error columns) to have been run.

create table if not exists public.website_buddy_whatsapp (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.website_buddy_applications (id) on delete cascade,
  template        text not null check (char_length(template) between 1 and 100),
  language        text not null check (char_length(language) between 1 and 20),
  sent_by         text not null check (char_length(sent_by) between 1 and 200),
  -- Written as false with error 'sending' before the call to Meta, then updated with the answer.
  ok              boolean not null default false,
  error           text check (error is null or char_length(error) <= 120),
  wa_message_id   text check (wa_message_id is null or char_length(wa_message_id) <= 200),
  -- True when the applicant had already been sent the message and the operator confirmed sending it again.
  resend          boolean not null default false,
  created_at      timestamptz not null default now()
);

create index if not exists website_buddy_whatsapp_application_idx
  on public.website_buddy_whatsapp (application_id, created_at desc);
create index if not exists website_buddy_whatsapp_created_idx
  on public.website_buddy_whatsapp (created_at desc);

comment on table public.website_buddy_whatsapp is
  'Every WhatsApp template send to a Pet Buddy applicant from the admin panel (buddy-applications send_whatsapp): who, when, result. ok = Meta accepted it (not necessarily delivered).';

-- Same lock as every website table: RLS on, no policies, so only the service role (the functions) can read or
-- write. The admin panel never reads the table directly.
alter table public.website_buddy_whatsapp enable row level security;
revoke all on public.website_buddy_whatsapp from anon, authenticated;
grant all on public.website_buddy_whatsapp to service_role;
