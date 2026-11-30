-- go-food-challenge.sql — Plus → Ernährung (4-Wochen-Challenge): Wochenplan Mahlzeiten, Tagesprotokoll, Bettgehzeit, Mitmachende
-- Idempotent. Voraussetzung: go-sicherheit-stufe2a.sql (go_current_account_id), go-messages.sql (go_messages).
-- Die Challenge selbst (Start, 28 Tage) bleibt die Buchung in support_orders (support.js challengeInfo).
--
--   go_food_settings  je Nutzer: Bettgehzeit (Abend-Check), Grundverbrauch (für Mitmachende sichtbar)
--   go_food_plan      Wochenplan je Wochentag (0 = So … 6 = Sa wie JS getDay): Uhrzeit, Mahlzeit, Text, kcal geschätzt
--   go_food_log       Tagesprotokoll: Mahlzeiten (meal) und Bewegung (move) mit kcal; plan_id = aus dem Wochenplan übernommen
--   go_food_days      Tag abgeschlossen (Abend-Check)
--   go_food_buddies   Mitmachende: Freund (eigene Challenge) oder Coach (sieht mit); pending → accepted / declined
--   go_food_peer(p)   (nicht mehr zum Lesen genutzt: Einträge sind privat, go_food_privat_ziel)
--   go_food_invite(p_to, p_role), go_food_answer(p_id, p_accept)   mit Nachricht an die andere Person

create table if not exists go_food_settings (
  account_id uuid primary key references go_accounts(id) on delete cascade,
  bedtime text not null default '22:30' check (bedtime ~ '^[0-2][0-9]:[0-5][0-9]$'),
  bmr int check (bmr is null or bmr between 800 and 5000),
  updated_at timestamptz not null default now()
);
create table if not exists go_food_plan (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references go_accounts(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  at text not null default '12:00' check (at ~ '^[0-2][0-9]:[0-5][0-9]$'),
  meal text not null default 'Mahlzeit',
  text text not null default '',
  kcal int,
  created_at timestamptz not null default now()
);
create index if not exists go_food_plan_acc_idx on go_food_plan (account_id, weekday, at);
create table if not exists go_food_log (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references go_accounts(id) on delete cascade,
  day date not null,
  at text check (at is null or at ~ '^[0-2][0-9]:[0-5][0-9]$'),
  kind text not null default 'meal' check (kind in ('meal', 'move')),
  title text not null default '',
  text text not null default '',
  kcal int not null default 0,
  protein int, carbs int, fat int,
  plan_id uuid references go_food_plan(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists go_food_log_acc_day_idx on go_food_log (account_id, day);
create table if not exists go_food_days (
  account_id uuid not null references go_accounts(id) on delete cascade,
  day date not null,
  closed_at timestamptz not null default now(),
  primary key (account_id, day)
);
create table if not exists go_food_buddies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references go_accounts(id) on delete cascade,
  member_id uuid not null references go_accounts(id) on delete cascade,
  role text not null default 'friend' check (role in ('friend', 'coach')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (owner_id, member_id)
);

create or replace function go_food_peer(p_account uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select p_account = go_current_account_id()
    or exists (select 1 from go_food_buddies b where b.status = 'accepted'
      and ((b.owner_id = go_current_account_id() and b.member_id = p_account)
        or (b.member_id = go_current_account_id() and b.owner_id = p_account)));
$$;
grant execute on function go_food_peer(uuid) to anon, authenticated;

alter table go_food_settings enable row level security;
alter table go_food_plan enable row level security;
alter table go_food_log enable row level security;
alter table go_food_days enable row level security;
alter table go_food_buddies enable row level security;

do $$
declare t text;
begin
  foreach t in array array['go_food_settings', 'go_food_plan', 'go_food_log', 'go_food_days'] loop
    execute format('drop policy if exists %I on %I', t || '_read', t);
    execute format('create policy %I on %I for select to anon, authenticated using (go_food_peer(account_id))', t || '_read', t);
    execute format('drop policy if exists %I on %I', t || '_own', t);
    execute format('create policy %I on %I for all to anon, authenticated using (account_id = go_current_account_id()) with check (account_id = go_current_account_id())', t || '_own', t);
    execute format('grant select, insert, update, delete on %I to anon, authenticated', t);
  end loop;
end $$;

drop policy if exists go_food_buddies_read on go_food_buddies;
create policy go_food_buddies_read on go_food_buddies for select to anon, authenticated
  using (owner_id = go_current_account_id() or member_id = go_current_account_id());
drop policy if exists go_food_buddies_del on go_food_buddies;
create policy go_food_buddies_del on go_food_buddies for delete to anon, authenticated
  using (owner_id = go_current_account_id() or member_id = go_current_account_id());
grant select, delete on go_food_buddies to anon, authenticated;

create or replace function go_food_invite(p_to uuid, p_role text default 'friend')
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_me uuid := go_current_account_id();
  v_id uuid;
  v_role text := case when p_role = 'coach' then 'coach' else 'friend' end;
begin
  if v_me is null then raise exception 'Nicht angemeldet'; end if;
  if p_to is null or p_to = v_me then raise exception 'Ungültig'; end if;
  insert into go_food_buddies (owner_id, member_id, role, status)
  values (v_me, p_to, v_role, 'pending')
  on conflict (owner_id, member_id) do update set role = excluded.role,
    status = case when go_food_buddies.status = 'accepted' then 'accepted' else 'pending' end
  returning id into v_id;
  insert into go_messages (to_id, from_id, kind, body)
  values (p_to, v_me, 'food_invite',
    go_first_name(v_me) || case when v_role = 'coach'
      then ' möchte, dass Du die 4 Wochen Ernährung als Coach begleitest. Plus → Ernährung: annehmen.'
      else ' lädt Dich zu 4 Wochen Ernährung ein. Plus → Ernährung: mitmachen.' end);
  return v_id;
end $$;
revoke all on function go_food_invite(uuid, text) from public;
grant execute on function go_food_invite(uuid, text) to anon, authenticated;

create or replace function go_food_answer(p_id uuid, p_accept boolean)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_me uuid := go_current_account_id();
  v_b record;
begin
  select * into v_b from go_food_buddies where id = p_id and member_id = v_me;
  if not found then raise exception 'Einladung nicht gefunden'; end if;
  update go_food_buddies set status = case when p_accept then 'accepted' else 'declined' end where id = p_id;
  insert into go_messages (to_id, from_id, kind, body)
  values (v_b.owner_id, v_me, 'food_invite',
    go_first_name(v_me) || case when p_accept then ' ist bei Deinen 4 Wochen Ernährung dabei.' else ' macht bei den 4 Wochen Ernährung nicht mit.' end);
  return case when p_accept then 'accepted' else 'declined' end;
end $$;
revoke all on function go_food_answer(uuid, boolean) from public;
grant execute on function go_food_answer(uuid, boolean) to anon, authenticated;

-- 30.11.2026 (Wunsch Joscha): Einträge privat, nur die Zusammenfassung nach dem Abend-Check geht an Mitmachende (go_aktuell_posts).
-- Ziel-Defizit je Nutzer (Onboarding).
alter table go_food_settings add column if not exists goal_deficit int not null default 500 check (goal_deficit between 0 and 1500);
do $$
declare t text;
begin
  foreach t in array array['go_food_settings', 'go_food_plan', 'go_food_log', 'go_food_days'] loop
    execute format('drop policy if exists %I on %I', t || '_read', t);
  end loop;
end $$;
