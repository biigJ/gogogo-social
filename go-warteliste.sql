-- go-warteliste.sql — Anmeldungen von der Startseite gogogo.social (2026-12-01). Angewendet.
-- Jeder darf sich eintragen (anon insert), lesen/ändern nur Admins (Admin → Warteliste).
create table if not exists go_waitlist (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  contact text not null check (length(trim(contact)) between 4 and 120),
  interests text[] not null default '{}' check (interests <@ array['buddy','plan','zirkel']::text[]),
  referred_by text check (referred_by is null or length(referred_by) <= 80),
  source text default 'start' check (source is null or length(source) <= 40),
  status text not null default 'neu' check (status in ('neu','kontaktiert','eingeladen')),
  created_at timestamptz not null default now()
);
alter table go_waitlist enable row level security;

drop policy if exists go_waitlist_insert on go_waitlist;
create policy go_waitlist_insert on go_waitlist for insert to anon, authenticated
  with check (status = 'neu');

drop policy if exists go_waitlist_admin on go_waitlist;
create policy go_waitlist_admin on go_waitlist for all to anon, authenticated
  using (go_is_admin()) with check (go_is_admin());

-- 2026-12-01: Startseite schickt direkt einen Zugangscode per E-Mail (Supabase Auth OTP). WhatsApp optional.
alter table go_waitlist add column if not exists phone text check (phone is null or length(phone) <= 40);
alter table go_waitlist add column if not exists code_sent boolean not null default false;
