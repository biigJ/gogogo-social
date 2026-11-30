-- go-food-recipes.sql — Plus → Ernährung: Meine Rezepte (food-challenge.js)
-- Rezepte wachsen aus den eigenen Mahlzeiten (go_food_log). Diese Tabelle speichert,
-- was der Nutzer daran ändert: Name, Zutaten, kcal, ausgeblendet; plus selbst angelegte Rezepte.
-- key = normalisierter Mahlzeit-Text, aus dem das Rezept entstanden ist (leer bei neu angelegten).
create table if not exists go_food_recipes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references go_accounts(id) on delete cascade,
  key text not null default '',
  name text not null default '' check (length(name) <= 80),
  text text not null default '' check (length(text) <= 1000),
  meal text not null default '',
  kcal integer check (kcal is null or (kcal >= 0 and kcal <= 10000)),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists go_food_recipes_key_uniq on go_food_recipes (account_id, key) where key <> '';
create index if not exists go_food_recipes_account_idx on go_food_recipes (account_id);

alter table go_food_recipes enable row level security;
drop policy if exists go_food_recipes_own on go_food_recipes;
create policy go_food_recipes_own on go_food_recipes for all to anon, authenticated
  using (account_id = go_current_account_id()) with check (account_id = go_current_account_id());
grant select, insert, update, delete on go_food_recipes to anon, authenticated;
