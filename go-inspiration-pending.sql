-- go-inspiration-pending.sql — Veröffentlichte Porträts erweitern: Änderung wird eingereicht, die freigegebene Fassung bleibt online (2026-11-30)
-- pending: vorgeschlagene Fassung (Text, Fotos, Film, Steckbrief, Layout), pending_at: wann eingereicht. Admin übernimmt oder lehnt ab.
alter table go_inspiration add column if not exists pending jsonb;
alter table go_inspiration add column if not exists pending_at timestamptz;

create or replace function go_inspiration_propose(p_id uuid, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := go_current_account_id();
begin
  if v_me is null then raise exception 'nicht angemeldet'; end if;
  update go_inspiration
     set pending = (coalesce(p_data, '{}'::jsonb) - 'id' - 'account_id' - 'published' - 'status' - 'sort' - 'created_by' - 'pending' - 'pending_at' - 'review_note'),
         pending_at = now(), review_note = null
   where id = p_id and account_id = v_me and published;
  if not found then raise exception 'Beitrag nicht gefunden'; end if;
end $$;
grant execute on function go_inspiration_propose(uuid, jsonb) to anon, authenticated;
