-- go-konto-selbst.sql — Einstellungen → Konto: pausieren oder endgültig löschen (Nutzer selbst)
-- Idempotent. Voraussetzung: go-nutzer-papierkorb.sql (deleted_at, go_account_active, go_cleanup_backup), go-sicherheit-stufe2a.sql.
--
-- go_accounts.paused_at        pausiert: Profil, Events und Beiträge für andere unsichtbar, Daten bleiben;
--                              der Nutzer selbst sieht alles und kann beim nächsten Öffnen fortsetzen
-- go_set_my_pause(p_on)        pausieren (true) / fortsetzen (false), nur das eigene Konto
-- go_delete_my_account()       endgültig löschen, nur das eigene Konto, nicht für Admins; Sicherung in go_cleanup_backup

alter table go_accounts add column if not exists paused_at timestamptz;

/* aktiv = nicht im Papierkorb und nicht pausiert (außer für sich selbst) */
create or replace function go_account_active(p_account uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select a.deleted_at is null and (a.paused_at is null or a.id = go_current_account_id())
                   from go_accounts a where a.id = p_account), true);
$$;
grant execute on function go_account_active(uuid) to anon, authenticated;

drop policy if exists "go_accounts_hide_trashed" on go_accounts;
create policy "go_accounts_hide_trashed" on go_accounts as restrictive for select to anon, authenticated
  using ((deleted_at is null and (paused_at is null or id = go_current_account_id())) or go_is_admin());

create or replace function go_set_my_pause(p_on boolean)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := go_current_account_id();
  v_at timestamptz;
begin
  if v_me is null then raise exception 'Nicht angemeldet'; end if;
  update go_accounts set paused_at = case when coalesce(p_on, true) then coalesce(paused_at, now()) else null end
  where id = v_me returning paused_at into v_at;
  return v_at;
end $$;
revoke all on function go_set_my_pause(boolean) from public;
grant execute on function go_set_my_pause(boolean) to anon, authenticated;

create or replace function go_delete_my_account()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := go_current_account_id();
  v_name text;
  r record;
  n int;
begin
  if v_me is null then raise exception 'Nicht angemeldet'; end if;
  select name into v_name from go_accounts where id = v_me;
  if v_name is null then raise exception 'Konto nicht gefunden'; end if;
  if exists (select 1 from go_accounts where id = v_me and is_admin) then
    raise exception 'Admin-Konten können nicht selbst gelöscht werden';
  end if;

  insert into go_cleanup_backup (account_id, tbl, row_data)
  select a.id, 'self-delete:go_accounts', to_jsonb(a) from go_accounts a where a.id = v_me;

  /* Tabellen ohne Fremdschlüssel auf go_accounts (wie go_admin_delete_account) */
  for r in
    select * from (values
      ('go_friends', 'account_id'), ('go_friends', 'friend_id'),
      ('go_coach_requests', 'user_id'), ('go_coach_requests', 'coach_id'),
      ('go_event_requests', 'requester_id'), ('go_event_requests', 'owner_id'),
      ('go_ffc_sessions', 'account_id'),
      ('go_exercise_submissions', 'account_id'),
      ('go_wa_reminder_log', 'account_id'),
      ('go_coach_plans', 'account_id'),
      ('coach_notes', 'coachee_id'), ('coach_notes', 'coach_id')
    ) as t(tbl, col)
  loop
    if exists (
      select 1 from information_schema.columns c
      join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
      where c.table_schema = 'public' and c.table_name = r.tbl and c.column_name = r.col
        and t.table_type = 'BASE TABLE'
    ) then
      execute format('delete from %I where %I = $1', r.tbl, r.col) using v_me;
      get diagnostics n = row_count;
    end if;
  end loop;

  delete from storage.objects where bucket_id = 'go-avatars' and name = v_me::text || '.png';
  update go_accounts set trainer_id = null where trainer_id = v_me;
  delete from go_accounts where id = v_me;
  return jsonb_build_object('deleted', true);
end $$;
revoke all on function go_delete_my_account() from public;
grant execute on function go_delete_my_account() to anon, authenticated;
