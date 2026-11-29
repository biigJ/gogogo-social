-- go-sicherheit-stufe2a.sql — Datenschutz Stufe 2a: Sitzungsschlüssel statt Konto-ID, Admin nur mit PIN
-- Idempotent. Im Supabase SQL-Editor (gogogo, agpyse…) ausführen.
--
-- Vorher: Identität kam allein aus dem Header x-go-account-id. Wer die ID eines Admins kannte
-- (go_accounts ist öffentlich lesbar), war in der App Admin.
-- Jetzt:
--   go_session_issue(p_account, p_code, p_pin) gibt einen geheimen Sitzungsschlüssel zurück
--     normale Konten: Login-Code muss passen
--     Admin-Konten:   Admin-PIN muss passen (5 Fehlversuche → 15 Min gesperrt)
--   Die App schickt den Schlüssel als Header x-go-session.
--   go_current_account_id(): gültiger Schlüssel → Konto. Ohne Schlüssel gilt x-go-account-id
--     übergangsweise weiter, aber NIE für Admin-Konten.
--   go_accounts: Löschen per REST nur noch für Admins (Konto löschen läuft über delete_go_user).
--   delete_go_user / change_go_user_code: nur Admin, das Konto selbst oder mit passendem Login-Code.
-- Stufe 2b (später): Fallback x-go-account-id abschalten, Tabellen-Policies auf Sitzung umstellen.

create table if not exists go_sessions (
  token_hash text primary key,
  account_id uuid not null references go_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create index if not exists go_sessions_account_idx on go_sessions(account_id);
alter table go_sessions enable row level security;
revoke all on go_sessions from anon, authenticated;

create table if not exists go_admin_keys (
  account_id uuid primary key references go_accounts(id) on delete cascade,
  pin_hash text not null,
  failed integer not null default 0,
  locked_until timestamptz
);
alter table go_admin_keys enable row level security;
revoke all on go_admin_keys from anon, authenticated;

create or replace function go_hash(p text)
returns text language sql immutable set search_path = public
as $$ select encode(sha256(convert_to(coalesce(p, ''), 'UTF8')), 'hex'); $$;
revoke execute on function go_hash(text) from anon, authenticated, public;

-- Identität: Sitzungsschlüssel zuerst, sonst (übergangsweise) Konto-ID – nie für Admins
create or replace function go_current_account_id()
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_token text := nullif(trim(coalesce(v_headers ->> 'x-go-session', '')), '');
  v_raw text;
  v_id uuid;
begin
  if v_token is not null then
    select s.account_id into v_id from go_sessions s where s.token_hash = go_hash(v_token);
    if v_id is not null then return v_id; end if;
  end if;
  v_raw := nullif(trim(coalesce(
    v_headers ->> 'x-go-account-id',
    nullif(current_setting('request.jwt.claims', true), '')::json ->> 'go_account_id',
    ''
  )), '');
  if v_raw is null or v_raw !~* '^[0-9a-f-]{36}$' then return null; end if;
  v_id := v_raw::uuid;
  if exists (select 1 from go_accounts a where a.id = v_id and a.is_admin) then return null; end if;
  return v_id;
end $$;
grant execute on function go_current_account_id() to anon, authenticated;

create or replace function go_session_issue(p_account uuid, p_code text default null, p_pin text default null)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_acc go_accounts%rowtype;
  v_key go_admin_keys%rowtype;
  v_token text;
begin
  select * into v_acc from go_accounts where id = p_account and deleted_at is null;
  if not found then raise exception 'login_failed'; end if;

  if v_acc.is_admin then
    select * into v_key from go_admin_keys where account_id = p_account;
    if not found then raise exception 'pin_not_set'; end if;
    if v_key.locked_until is not null and v_key.locked_until > now() then raise exception 'pin_locked'; end if;
    if nullif(trim(coalesce(p_pin, '')), '') is null then raise exception 'pin_required'; end if;
    if v_key.pin_hash <> go_hash(p_account::text || ':' || trim(p_pin)) then
      update go_admin_keys
         set failed = failed + 1,
             locked_until = case when failed + 1 >= 5 then now() + interval '15 minutes' else locked_until end
       where account_id = p_account;
      raise exception 'pin_wrong';
    end if;
    update go_admin_keys set failed = 0, locked_until = null where account_id = p_account;
  else
    if nullif(trim(coalesce(p_code, '')), '') is null
       or trim(p_code) is distinct from trim(coalesce(v_acc.invite_code, '')) then
      raise exception 'login_failed';
    end if;
  end if;

  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into go_sessions(token_hash, account_id) values (go_hash(v_token), p_account);
  return v_token;
end $$;
grant execute on function go_session_issue(uuid, text, text) to anon, authenticated;

create or replace function go_session_end()
returns void
language sql
security definer
set search_path = public
as $$
  delete from go_sessions
   where token_hash = go_hash(nullif(current_setting('request.headers', true), '')::json ->> 'x-go-session');
$$;
grant execute on function go_session_end() to anon, authenticated;

-- Admin-PIN setzen/ändern: nur im SQL-Editor
--   insert into go_admin_keys(account_id, pin_hash) values ('<id>', go_hash('<id>:<PIN>'))
--   on conflict (account_id) do update set pin_hash = excluded.pin_hash, failed = 0, locked_until = null;

-- go_accounts: Löschen per REST nur Admin
drop policy if exists go_accounts_delete_anon on go_accounts;
create policy go_accounts_delete_anon on go_accounts for delete to anon, authenticated using (go_is_admin());

-- Konto löschen / Code ändern: nur Admin, das Konto selbst oder mit passendem Login-Code
create or replace function go_may_manage_account(p_account uuid, p_code text default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_account is not null and (
    go_is_admin()
    or p_account = go_current_account_id()
    or exists (select 1 from go_accounts a
               where a.id = p_account and not a.is_admin
                 and nullif(trim(coalesce(p_code, '')), '') is not null
                 and trim(p_code) = trim(coalesce(a.invite_code, '')))
  );
$$;
grant execute on function go_may_manage_account(uuid, text) to anon, authenticated;

-- delete_go_user: Prüfung nach Auflösung des Kontos (Fehler rollt alles zurück)
create or replace function public.delete_go_user(p_invite_id uuid default null, p_account_id uuid default null, p_serial text default null, p_code text default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_account_id uuid;
  v_code text;
  v_serial text;
begin
  v_serial := nullif(trim(p_serial), '');
  v_code := nullif(trim(p_code), '');

  if p_invite_id is not null then
    select serial_number, code into v_serial, v_code from go_invite_codes where id = p_invite_id;
    delete from go_invite_codes where id = p_invite_id;
  end if;

  if p_account_id is not null then v_account_id := p_account_id; end if;

  if v_account_id is null and v_serial is not null then
    select id, invite_code into v_account_id, v_code from go_accounts where serial_number = v_serial limit 1;
  end if;

  if v_account_id is null and v_code is not null then
    select id, serial_number into v_account_id, v_serial from go_accounts where invite_code = v_code limit 1;
  end if;

  if v_account_id is not null then
    if not go_may_manage_account(v_account_id, p_code) then raise exception 'nicht erlaubt'; end if;
    select invite_code, serial_number into v_code, v_serial from go_accounts where id = v_account_id;
  elsif not go_is_admin() and nullif(trim(p_code), '') is null then
    raise exception 'nicht erlaubt';
  end if;

  if p_invite_id is null then
    if v_serial is not null then
      delete from go_invite_codes where serial_number = v_serial;
    elsif v_code is not null then
      delete from go_invite_codes where code = v_code;
    end if;
  end if;

  if v_code is not null and to_regclass('public.go_leads') is not null then
    delete from go_leads where invite_code = v_code;
  end if;

  if v_account_id is not null then
    delete from storage.objects where bucket_id = 'go-avatars' and name = v_account_id::text || '.png';
    delete from storage.objects where bucket_id = 'checkin-photos' and name like 'community/' || v_account_id::text || '%';
    update go_accounts set deleted_at = now(), updated_at = now() where id = v_account_id;
    delete from go_accounts where id = v_account_id;
  elsif v_code is not null then
    delete from go_accounts where invite_code = v_code and not is_admin;
  elsif v_serial is not null and go_is_admin() then
    delete from go_accounts where serial_number = v_serial and not is_admin;
  end if;
end;
$function$;

create or replace function public.change_go_user_code(p_account_id uuid, p_new_code text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_old_code text;
  v_serial text;
  v_new text;
begin
  v_new := nullif(trim(p_new_code), '');
  if p_account_id is null then raise exception 'Account nicht gefunden'; end if;
  if not go_may_manage_account(p_account_id, null) then raise exception 'nicht erlaubt'; end if;
  if v_new is null or v_new !~ '^\d{4}$' then raise exception 'Code muss 4 Ziffern haben'; end if;
  if exists (select 1 from go_invite_codes where code = v_new) then raise exception 'Code bereits vergeben'; end if;
  if exists (select 1 from go_accounts where invite_code = v_new and id <> p_account_id) then
    raise exception 'Code bereits vergeben';
  end if;

  select invite_code, serial_number into v_old_code, v_serial from go_accounts where id = p_account_id;
  if not found then raise exception 'Account nicht gefunden'; end if;

  update go_accounts set invite_code = v_new, updated_at = now() where id = p_account_id;

  if v_serial is not null then
    update go_invite_codes set code = v_new where serial_number = v_serial;
  elsif v_old_code is not null then
    update go_invite_codes set code = v_new where code = v_old_code;
  end if;
end;
$function$;
