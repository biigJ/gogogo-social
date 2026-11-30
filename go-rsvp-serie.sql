-- go-rsvp-serie.sql — Zusage zu einer Serie: eine Meldung statt einer je Woche (Wunsch Joscha 30.11.2026)
-- Idempotent. Ersetzt go_rsvp_sync aus go-rsvp-sync.sql.
-- Sagt jemand in einem Rutsch (gleiche Transaktion) für mehrere Termine desselben Events zu oder ab,
-- wird die erste Meldung umgeschrieben: „Louis nimmt teil: Oberkörpertraining, wiederkehrend dienstags um 13:00.“
create or replace function public.go_rsvp_sync()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_ev record;
  v_user uuid := coalesce(new.user_id, old.user_id);
  v_event uuid := coalesce(new.event_id, old.event_id);
  v_on boolean := tg_op <> 'DELETE' and new.status = 'zugesagt';
  v_was boolean := tg_op <> 'INSERT' and old.status = 'zugesagt';
  v_head text;
  v_prev uuid;
  v_days text[] := array['montags','dienstags','mittwochs','donnerstags','freitags','samstags','sonntags'];
begin
  if v_on = v_was then return coalesce(new, old); end if;
  if pg_trigger_depth() <= 1 then
    update go_workout_invites set status = case when v_on then 'accepted' else 'declined' end, updated_at = now()
    where event_id = v_event and to_id = v_user
      and status <> case when v_on then 'accepted' else 'declined' end
      and status in ('pending', 'maybe', 'accepted', 'declined');
  end if;
  select e.user_id, e.title, e.starts_at into v_ev from events e where e.id = v_event;
  if v_ev.user_id is not null and v_ev.user_id <> v_user and v_ev.starts_at > now() - interval '2 hours' then
    v_head := go_first_name(v_user) || case when v_on then ' nimmt teil: ' else ' hat abgesagt: ' end || coalesce(v_ev.title, 'Training') || ', ';
    /* schon eine Meldung aus derselben Transaktion zum selben Event-Titel: Serie */
    select m.id into v_prev from go_messages m
    where m.kind = 'rsvp' and m.to_id = v_ev.user_id and m.from_id = v_user and m.created_at = now()
      and left(m.body, length(v_head)) = v_head
    limit 1;
    if v_prev is not null then
      update go_messages set body = v_head || 'wiederkehrend ' ||
        v_days[extract(isodow from v_ev.starts_at at time zone 'Europe/Berlin')::int] || ' um ' ||
        to_char(v_ev.starts_at at time zone 'Europe/Berlin', 'HH24:MI') || '.'
      where id = v_prev;
    else
      insert into go_messages (to_id, from_id, kind, body)
      values (v_ev.user_id, v_user, 'rsvp',
        v_head || to_char(v_ev.starts_at at time zone 'Europe/Berlin', 'DD.MM. "um" HH24:MI') || '.');
    end if;
  end if;
  return coalesce(new, old);
end $function$;
