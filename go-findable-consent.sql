-- go-findable-consent.sql — Zustimmung zur Auffindbarkeit über Orte (2026-11-30)
-- Wer places_findable einschaltet, setzt vorher einen Haken (Zustimmung + Nutzungsbedingungen/Datenschutz gelesen).
-- Zeitpunkt der Zustimmung als Nachweis. Idempotent.
alter table go_accounts add column if not exists findable_consent_at timestamptz;
