-- go-inspiration.sql — Plus → Inspiration: Porträts von Menschen aus der Community (2026-11-30)
-- Je Beitrag: Steckbrief (Name, Ziel, Besonderheit, Voraussetzungen, Trainingskonzept, Lifestyle, Geschichte),
-- Editorial-Text, 1 bis 3 Fotos und ein Film von etwa 30 Sekunden (Mini-Interview, Alltag, 1 bis 3 Trainingssequenzen).
-- account_id verknüpft den Beitrag mit dem Profil der Person (später: Film in der Freundessuche).
-- Lesen: veröffentlichte Beiträge alle, Entwürfe nur Admins. Schreiben nur Admins. Idempotent.

create table if not exists go_inspiration (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references go_accounts(id) on delete set null,
  name text not null,
  headline text,
  ziel text,
  besonderheit text,
  voraussetzungen text,
  trainingskonzept text,
  lifestyle text,
  geschichte text,
  editorial text,
  photos text[] not null default '{}' check (coalesce(array_length(photos, 1), 0) <= 3),
  film_url text,
  film_poster text,
  film_sec int not null default 30,
  film_parts jsonb not null default '{}'::jsonb, -- { interview, alltag, training: [..] } Regie-Notizen
  published boolean not null default false,
  sort int not null default 0,
  created_by uuid references go_accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists go_inspiration_account on go_inspiration(account_id);

alter table go_inspiration enable row level security;
drop policy if exists go_inspiration_read on go_inspiration;
create policy go_inspiration_read on go_inspiration for select to anon, authenticated using (published or go_is_admin());
drop policy if exists go_inspiration_admin on go_inspiration;
create policy go_inspiration_admin on go_inspiration for all to anon, authenticated using (go_is_admin()) with check (go_is_admin());
grant select, insert, update, delete on go_inspiration to anon, authenticated;

-- Fotos und Filme: eigener öffentlicher Speicher (Filme bis 100 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('go-inspiration', 'go-inspiration', true, 104857600, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists go_inspiration_files_select on storage.objects;
create policy go_inspiration_files_select on storage.objects for select using (bucket_id = 'go-inspiration');
drop policy if exists go_inspiration_files_insert on storage.objects;
create policy go_inspiration_files_insert on storage.objects for insert with check (bucket_id = 'go-inspiration');
drop policy if exists go_inspiration_files_update on storage.objects;
create policy go_inspiration_files_update on storage.objects for update using (bucket_id = 'go-inspiration') with check (bucket_id = 'go-inspiration');
