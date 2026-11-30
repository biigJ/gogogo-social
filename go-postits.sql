-- go-postits.sql — Stressabbau-Zettel („Mental Upload“) dauerhaft und geräteübergreifend (2026-11-30)
-- Bisher nur localStorage, „Alles klar“ hat den Zettel gelöscht. Jetzt: gelesen = read_at, Liste unter Plus → Stressabbau.
-- Nur der Besitzer sieht und ändert seine Zettel. Idempotent.

create table if not exists go_postits (
  account_id uuid not null references go_accounts(id) on delete cascade,
  event_id   uuid not null,
  text       text not null check (length(text) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at    timestamptz,
  primary key (account_id, event_id)
);

alter table go_postits enable row level security;
drop policy if exists go_postits_own on go_postits;
create policy go_postits_own on go_postits
  for all using (account_id = go_current_account_id())
  with check (account_id = go_current_account_id());

grant select, insert, update, delete on go_postits to anon, authenticated;
