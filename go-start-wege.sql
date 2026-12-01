-- go-start-wege.sql — Drei Wege von der Startseite (Leute, Plan, Zirkel) in die App (2026-12-01)
-- Idempotent. Die Häkchen der Startseite steuern die ersten Schritte in der App (go-onboarding.js).
-- start_wege: was der Nutzer angekreuzt hat (buddy, plan, zirkel). Leer/null = alter Ablauf.
alter table go_accounts add column if not exists start_wege text[];

-- Häkchen aus der Warteliste zum eigenen Konto (gleiche E-Mail), falls der Code auf einem anderen Gerät
-- eingegeben wurde. Nur das eigene Konto, nur die Häkchen, sonst nichts aus der Warteliste.
create or replace function go_my_start_wege()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select w.interests
  from go_waitlist w
  join go_accounts a on a.email is not null and lower(a.email) = lower(trim(w.contact))
  where a.id = go_current_account_id()
  order by w.created_at desc
  limit 1
$$;
revoke all on function go_my_start_wege() from public;
grant execute on function go_my_start_wege() to anon, authenticated;
