-- go-inspiration-layout.sql — Reihenfolge der Blöcke je Beitrag (Admins schieben). Angewendet.
alter table go_inspiration add column if not exists layout text[];
