-- go-inspiration-submit.sql — Inspiration: Nutzer reichen ihr eigenes Porträt ein, Admins prüfen, bearbeiten und geben frei (2026-11-30)
-- status: entwurf (nur ich) → eingereicht (wartet auf Admin) → veroeffentlicht | abgelehnt. published bleibt das Sichtbar-Flag.
-- Nutzer: nur für sich selbst (account_id = ich), nie veröffentlichen, nach Freigabe nicht mehr ändern. Admins: alles. Idempotent.

alter table go_inspiration add column if not exists status text not null default 'entwurf';
alter table go_inspiration drop constraint if exists go_inspiration_status_check;
alter table go_inspiration add constraint go_inspiration_status_check check (status in ('entwurf', 'eingereicht', 'veroeffentlicht', 'abgelehnt'));
alter table go_inspiration add column if not exists review_note text;
update go_inspiration set status = 'veroeffentlicht' where published and status <> 'veroeffentlicht';

drop policy if exists go_inspiration_read on go_inspiration;
create policy go_inspiration_read on go_inspiration for select to anon, authenticated
  using (published or go_is_admin() or account_id = go_current_account_id());

drop policy if exists go_inspiration_own_insert on go_inspiration;
create policy go_inspiration_own_insert on go_inspiration for insert to anon, authenticated
  with check (account_id = go_current_account_id() and created_by = go_current_account_id()
              and not published and status in ('entwurf', 'eingereicht'));

drop policy if exists go_inspiration_own_update on go_inspiration;
create policy go_inspiration_own_update on go_inspiration for update to anon, authenticated
  using (account_id = go_current_account_id() and not published and status <> 'veroeffentlicht')
  with check (account_id = go_current_account_id() and not published and status in ('entwurf', 'eingereicht'));

drop policy if exists go_inspiration_own_delete on go_inspiration;
create policy go_inspiration_own_delete on go_inspiration for delete to anon, authenticated
  using (account_id = go_current_account_id() and not published);
