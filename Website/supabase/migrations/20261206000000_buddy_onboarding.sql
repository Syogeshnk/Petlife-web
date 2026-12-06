-- Pet Buddy onboarding (owner 6 Dec 2026).
--
-- 1. When someone applies on the website, submit-form now also sends THEM the app links: an email from
--    hr@petlifeindia.co and, once the WhatsApp template is approved and its two secrets are set, a WhatsApp
--    message. These columns record what went out, so the admin panel can show it.
-- 2. The admin panel's "Website applications" page (buddy-applications function) lists the applications and
--    sends an onboarding email to the ones the operator ticks. Every send is one row in website_buddy_emails.
--
-- Run once in the website project's SQL editor (fazxqwlaxrahqpojousl). Safe to run again.

alter table public.website_buddy_applications
  add column if not exists welcome_email_sent_at   timestamptz,
  add column if not exists whatsapp_sent_at        timestamptz,
  add column if not exists whatsapp_error          text check (whatsapp_error is null or char_length(whatsapp_error) <= 120),
  add column if not exists onboarding_email_count  integer not null default 0,
  add column if not exists last_onboarding_email_at timestamptz,
  add column if not exists last_onboarding_email_by text check (last_onboarding_email_by is null or char_length(last_onboarding_email_by) <= 200);

comment on column public.website_buddy_applications.welcome_email_sent_at is
  'When submit-form emailed the applicant the app links (null: not sent, or sent before 6 Dec 2026).';
comment on column public.website_buddy_applications.whatsapp_sent_at is
  'When Meta accepted the pet_buddy_app_links WhatsApp message (accepted, not necessarily delivered).';
comment on column public.website_buddy_applications.whatsapp_error is
  'Why the WhatsApp message did not go: not_configured (no secrets yet) or graph_<Meta error code>.';

-- One row per onboarding email sent from the admin panel. The body is kept so a later reader can see what
-- the applicant was told.
create table if not exists public.website_buddy_emails (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.website_buddy_applications (id) on delete cascade,
  to_email        text not null,
  subject         text not null check (char_length(subject) between 1 and 200),
  body            text not null check (char_length(body) between 1 and 5000),
  sent_by         text not null check (char_length(sent_by) between 1 and 200),
  resend_id       text,
  ok              boolean not null,
  error           text,
  created_at      timestamptz not null default now()
);

create index if not exists website_buddy_emails_application_idx
  on public.website_buddy_emails (application_id, created_at desc);

comment on table public.website_buddy_emails is
  'Onboarding emails sent to Pet Buddy applicants from the admin panel (buddy-applications function).';

-- Same lock as every website table: RLS on, no policies, so only the service role (the functions) can read or
-- write. The admin panel never reads the table directly.
alter table public.website_buddy_emails enable row level security;
revoke all on public.website_buddy_emails from anon, authenticated;
grant all on public.website_buddy_emails to service_role;
