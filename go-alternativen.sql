-- go-alternativen.sql — Alternativen-Katalog (Aktuell → Kreis → Alternative)
-- Idempotent. Im Supabase SQL-Editor (gogogo, agpyse…) ausführen.
-- Voraussetzung: go-admin.sql (go_is_admin), go-courses-support.sql (go_is_coach_of), go-alternative.sql (item_type 'alternative').
--
--   go_alternatives              kleine, abgeschwächte Varianten statt eines geplanten Events, Level 1–3
--     fits                       welche Events sie ersetzen (Schlüssel siehe unten, Zuordnung im Code: natalyaalice/alternatives.js → eventTags)
--     goals                      passt besonders zu diesen Profilzielen (go_accounts.training_goal), nur Reihenfolge
--     category                   so wird das Event geloggt: kraft | ausdauer | alternative
--   go_alternative_assignments   Coach legt die Auswahl je Coachee fest. Hat ein Coachee eine Auswahl,
--                                sieht er nur diese (passende zuerst), sonst schlägt die App aus dem Katalog vor.
--   events.alternative_id        welche Alternative ein Event war
--
-- fits-Schlüssel: kraft_ganz, kraft_unten, kraft_oben, lauf, rad, schwimmen, ausdauer, box, zirkel, mobil, bewegung
-- Verwaltung: Admin → Alternativen (nur Admins schreiben). Inhalte = Entwurf, bitte fachlich prüfen.

create table if not exists go_alternatives (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  title text not null,
  description text,
  category text not null default 'alternative' check (category in ('kraft', 'ausdauer', 'alternative')),
  level int not null default 1 check (level between 1 and 3),
  fits text[] not null default '{}',
  goals text[] not null default '{}',
  minutes int,
  sort int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists go_alternatives_fits_idx on go_alternatives using gin (fits);

alter table go_alternatives enable row level security;
drop policy if exists "go_alternatives_read" on go_alternatives;
create policy "go_alternatives_read" on go_alternatives for select to anon, authenticated using (true);
drop policy if exists "go_alternatives_admin" on go_alternatives;
create policy "go_alternatives_admin" on go_alternatives for all to anon, authenticated
  using (go_is_admin()) with check (go_is_admin());
grant select, insert, update, delete on go_alternatives to anon, authenticated;

create table if not exists go_alternative_assignments (
  coachee_id uuid not null references go_accounts(id) on delete cascade,
  alternative_id uuid not null references go_alternatives(id) on delete cascade,
  assigned_by uuid references go_accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (coachee_id, alternative_id)
);
alter table go_alternative_assignments enable row level security;
drop policy if exists "go_alt_assign_read" on go_alternative_assignments;
create policy "go_alt_assign_read" on go_alternative_assignments for select to anon, authenticated
  using (coachee_id = go_current_account_id() or go_is_coach_of(coachee_id) or go_is_admin());
drop policy if exists "go_alt_assign_write" on go_alternative_assignments;
create policy "go_alt_assign_write" on go_alternative_assignments for all to anon, authenticated
  using (go_is_coach_of(coachee_id) or go_is_admin())
  with check (go_is_coach_of(coachee_id) or go_is_admin());
grant select, insert, update, delete on go_alternative_assignments to anon, authenticated;

alter table events add column if not exists alternative_id uuid references go_alternatives(id) on delete set null;

-- Startkatalog (Entwurf). Titel = was man macht, kurz. Keine Sätze/Wdh. als Felder.
insert into go_alternatives (slug, title, description, category, level, fits, goals, minutes, sort) values
  -- Kraft Ganzkörper
  ('kg1-kniebeuge-wand', '20 Kniebeugen + 20 Wand-Liegestütz', 'Beliebig aufteilen. Danach 1 Min Hocksitz.', 'kraft', 1, '{kraft_ganz,kraft_unten,kraft_oben,box,zirkel}', '{Gesund bleiben,Muskeln erhalten}', 10, 10),
  ('kg1-hocksitz-haengen', 'Hocksitz, Hängen, Hüfte öffnen', 'Je 3 Runden: 30 Sek Hocksitz, 20 Sek Hängen (oder Türrahmen-Dehnung), 30 Sek Hüftöffner je Seite.', 'kraft', 1, '{kraft_ganz,kraft_unten,mobil,bewegung}', '{Rücken stärken,Gelenke schonen}', 12, 11),
  ('kg2-50-50', '50 Liegestütz + 50 Kniebeugen', 'Beliebig aufteilen, sauber vor schnell. Knie-Liegestütz zählen.', 'kraft', 2, '{kraft_ganz,box,zirkel,kraft_oben,kraft_unten}', '{Muskeln erhalten,Hybrid Athlet}', 15, 12),
  ('kg2-kb-komplex', 'Kettlebell: Swings, Goblet Squats, Rudern', '4 Runden ruhig durch. Vorher 1 Min Hocksitz.', 'kraft', 2, '{kraft_ganz,kraft_unten,zirkel}', '{Muskeln erhalten,Rücken stärken}', 20, 13),
  ('kg3-100-100', '100 Liegestütz + 100 Kniebeugen + 50 Ausfallschritte', 'Aufteilen wie Du willst. Uhr laufen lassen.', 'kraft', 3, '{kraft_ganz,box,zirkel}', '{Hybrid Athlet,Muskeln erhalten}', 25, 14),
  ('kg3-burpee-leiter', 'Burpee-Leiter 1 bis 10', '1 Burpee, 1 Kniebeuge, 2, 2 … bis 10. Danach Hängen.', 'kraft', 3, '{kraft_ganz,zirkel,box}', '{Hybrid Athlet,Abnehmen}', 15, 15),
  -- Kraft Unterkörper
  ('ku1-stuhl', '15 Aufstehen vom Stuhl + 1 Min Hocksitz', '3 Runden. Langsam runter, zügig hoch.', 'kraft', 1, '{kraft_unten,kraft_ganz}', '{Gesund bleiben,Gelenke schonen,Gesund laufen}', 10, 20),
  ('ku1-bruecke', 'Glute Bridge + Wadenheben', '3 Runden je 15. Danach Hüftöffner.', 'kraft', 1, '{kraft_unten,lauf}', '{Rücken stärken,Gesund laufen,Gelenke schonen}', 10, 21),
  ('ku2-ausfall', '40 Ausfallschritte + 40 Kniebeugen', 'Aufteilen. Rucksack als Gewicht erlaubt.', 'kraft', 2, '{kraft_unten,kraft_ganz,zirkel}', '{Muskeln erhalten,Gesund laufen}', 15, 22),
  ('ku2-einbein', 'Einbeinig: Kreuzheben + Kniebeuge auf Bank', '3 Runden je Seite. Balance vor Tempo.', 'kraft', 2, '{kraft_unten,lauf}', '{Gesund laufen,Gelenke schonen}', 15, 23),
  ('ku3-wallsit-sprung', 'Wall Sit 2 Min + 30 Sprung-Kniebeugen', '3 Runden. Leise landen.', 'kraft', 3, '{kraft_unten,zirkel}', '{Hybrid Athlet}', 15, 24),
  -- Kraft Oberkörper
  ('ko1-wand', 'Wand-Liegestütz + Rudern mit Handtuch', '3 Runden je 12. Danach Hängen oder Brustdehnung.', 'kraft', 1, '{kraft_oben,kraft_ganz}', '{Rücken stärken,Gesund bleiben}', 10, 30),
  ('ko2-liegestuetz', '40 Liegestütz + 1 Min Unterarmstütz', 'Aufteilen. Knie erlaubt.', 'kraft', 2, '{kraft_oben,kraft_ganz,box}', '{Muskeln erhalten}', 12, 31),
  ('ko2-band', 'Band: Rudern, Pull-Apart, Überkopfdrücken', '3 Runden je 15.', 'kraft', 2, '{kraft_oben}', '{Rücken stärken,Muskeln erhalten}', 15, 32),
  ('ko3-dips-push', '50 Liegestütz + 30 Dips + 2 Min Hängen', 'Aufteilen. Hängen in mehreren Teilen.', 'kraft', 3, '{kraft_oben,box}', '{Hybrid Athlet,Muskeln erhalten}', 20, 33),
  -- Laufen
  ('l1-gehen', '20 Min zügig gehen', 'So schnell, dass Reden gerade noch geht.', 'ausdauer', 1, '{lauf,ausdauer,rad,schwimmen,bewegung}', '{Gesund laufen,Abnehmen,Gelenke schonen}', 20, 40),
  ('l1-geh-lauf', '15 Min: 1 Min laufen, 1 Min gehen', 'Locker. Danach Waden dehnen.', 'ausdauer', 1, '{lauf,ausdauer}', '{Gesund laufen,Abnehmen}', 15, 41),
  ('l2-20-locker', '20 Min locker laufen', 'Nasenatmung als Tempo-Bremse.', 'ausdauer', 2, '{lauf,ausdauer}', '{Gesund laufen,Abnehmen}', 20, 42),
  ('l2-treppe', '10 Min Treppen steigen', 'Jede Stufe, aufrecht. Runter gehen.', 'ausdauer', 2, '{lauf,ausdauer,zirkel,kraft_unten}', '{Abnehmen,Gesund laufen}', 10, 43),
  ('l3-intervalle', '6 × 1 Min zügig, 1 Min locker', '10 Min einlaufen. Gesamt etwa 25 Min.', 'ausdauer', 3, '{lauf,ausdauer,zirkel}', '{Hybrid Athlet}', 25, 44),
  ('l3-30-locker', '30 Min locker laufen', 'Am Ende 4 Steigerungen.', 'ausdauer', 3, '{lauf,ausdauer}', '{Hybrid Athlet,Gesund laufen}', 30, 45),
  -- Rad / Schwimmen
  ('r1-rad', '20 Min Rad fahren, locker', 'Alltag zählt: zur Arbeit, zum Einkauf.', 'ausdauer', 1, '{rad,ausdauer,lauf,bewegung}', '{Gelenke schonen,Abnehmen}', 20, 50),
  ('r2-rad', '30 Min Rad, 5 × 1 Min kräftig', 'Dazwischen 2 Min locker.', 'ausdauer', 2, '{rad,ausdauer}', '{Abnehmen,Hybrid Athlet}', 30, 51),
  ('s1-schwimm', '15 Min ruhig schwimmen', 'Pausen am Rand sind okay.', 'ausdauer', 1, '{schwimmen,ausdauer}', '{Gelenke schonen,Rücken stärken}', 15, 52),
  ('s2-schwimm', '25 Min schwimmen, 4 × 50 m zügig', 'Rest ruhig.', 'ausdauer', 2, '{schwimmen,ausdauer}', '{Gelenke schonen,Hybrid Athlet}', 25, 53),
  -- Boxen
  ('b1-schattenbox', '3 × 2 Min Schattenboxen', 'Locker auf den Fußballen. 1 Min Pause.', 'ausdauer', 1, '{box,ausdauer,zirkel}', '{Abnehmen,Gesund bleiben}', 10, 60),
  ('b2-schatten-kb', '5 × 2 Min Schattenboxen + 20 Kniebeugen', 'Kniebeugen in der Pause.', 'ausdauer', 2, '{box,zirkel,ausdauer}', '{Abnehmen,Hybrid Athlet}', 18, 61),
  ('b2-seil', '10 Min Seilspringen in Runden', '30 Sek springen, 30 Sek Pause. Ohne Seil: Hampelmann.', 'ausdauer', 2, '{box,zirkel,ausdauer}', '{Abnehmen,Hybrid Athlet}', 10, 62),
  ('b3-box-burpee', '6 × 3 Min Schattenboxen, Pause 10 Burpees', 'Hände oben lassen.', 'ausdauer', 3, '{box,zirkel}', '{Hybrid Athlet}', 25, 63),
  -- Zirkel / HYROX
  ('z1-mini', 'Mini-Zirkel: Kniebeugen, Wand-Liegestütz, Gehen', '3 Runden: je 10, dann 2 Min gehen.', 'kraft', 1, '{zirkel,kraft_ganz}', '{Gesund bleiben,Abnehmen}', 15, 70),
  ('z2-hyrox-light', 'HYROX light: 4 × (400 m laufen + 20 Ausfallschritte + 10 Burpees)', 'Ruhig durch, kein Rennen.', 'ausdauer', 2, '{zirkel,lauf,kraft_ganz}', '{Hybrid Athlet}', 25, 71),
  ('z3-hyrox', 'HYROX zu Hause: 5 × (500 m laufen + 30 Wall Balls oder Kniebeugen + 15 Burpees)', 'Pausen nur zum Trinken.', 'ausdauer', 3, '{zirkel,lauf}', '{Hybrid Athlet}', 35, 72),
  -- Mobilität / Bewegung
  ('m1-mobility', '10 Min Mobility: Hüfte, Brustwirbelsäule, Hocksitz', 'Ruhig atmen.', 'alternative', 1, '{mobil,bewegung,kraft_ganz,kraft_unten,kraft_oben}', '{Rücken stärken,Gelenke schonen}', 10, 80),
  ('m2-mobility', '20 Min Mobility mit Hängen und tiefer Kniebeuge', 'Mit leichtem Gewicht, wenn es sich gut anfühlt.', 'alternative', 2, '{mobil,bewegung,kraft_ganz}', '{Rücken stärken,Gelenke schonen}', 20, 81),
  ('w1-spazier', '30 Min Spaziergang', 'Ohne Handy in der Hand.', 'alternative', 1, '{bewegung,mobil,lauf,ausdauer}', '{Gesund bleiben,Abnehmen,Gelenke schonen}', 30, 90),
  ('w2-spazier-hocke', '45 Min gehen + 2 Min Hocksitz', 'Hocksitz unterwegs auf einer Bank oder an einer Wand.', 'alternative', 2, '{bewegung,lauf,ausdauer}', '{Abnehmen,Gesund bleiben}', 45, 91),
  ('w3-wandern', '60 Min zügig gehen, Hügel wenn möglich', '', 'alternative', 3, '{bewegung,ausdauer,lauf}', '{Abnehmen,Hybrid Athlet}', 60, 92)
on conflict (slug) do nothing;

-- Kontrolle
select level, count(*) from go_alternatives where is_active group by level order by level;
