-- go-test-kennzahlen.sql — Admin → Nutzung: Kennzahlen je Testgruppe und Woche. Nur Admins. Idempotent.
-- Setzt go-usage.sql und go-usage-admin.sql voraus.
--
-- Gruppen:  Friday Circle = Circle „FitnessFriday“ oder mit FFC-Konto eingeloggt (ffc_seen_at)
--           HYROX FF      = Circle „FF Schönhauser HYROX“
--           Coachees      = Konten mit trainer_id = aufrufender Admin
--           Alle          = alle aktiven Konten
-- Werte je Woche (Mo–So): Mitglieder, aktiv (min. 1 App-Start), App-Starts, Minuten in der App,
--           Zusagen (event_rsvps 'zugesagt'), erledigte Events (events 'erledigt')
-- Admin-Konten zählen nicht mit.

create or replace function public.go_admin_test_kpis(p_weeks integer default 6)
returns table(gruppe text, woche date, mitglieder integer, aktiv integer, starts integer,
              minuten integer, zusagen integer, erledigt integer)
language plpgsql stable security definer set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  v_me uuid := go_current_account_id();
begin
  if not go_is_admin() then raise exception 'not admin'; end if;
  return query
  with weeks as (
    select (date_trunc('week', now())::date - (7 * g)) w
    from generate_series(0, greatest(coalesce(p_weeks, 6), 1) - 1) g
  ),
  members as (
    select 'Friday Circle'::text gruppe, m.account_id
      from go_circle_members m join go_circles c on c.group_id = m.group_id
     where c.name = 'FitnessFriday'
    union
    select 'Friday Circle', a.id from go_accounts a where a.ffc_seen_at is not null
    union
    select 'HYROX FF', m.account_id
      from go_circle_members m join go_circles c on c.group_id = m.group_id
     where c.name = 'FF Schönhauser HYROX'
    union
    select 'Coachees', a.id from go_accounts a where a.trainer_id = v_me
    union
    select 'Alle', a.id from go_accounts a
  ),
  mem as (
    select x.gruppe, x.account_id from members x
      join go_accounts a on a.id = x.account_id and a.deleted_at is null and not a.is_admin
  )
  select m.gruppe, w.w,
         count(distinct m.account_id)::int,
         count(distinct s.account_id)::int,
         count(s.id)::int,
         (coalesce(sum(s.seconds), 0) / 60)::int,
         (select count(*) from event_rsvps r
           where r.status = 'zugesagt' and r.user_id in (select account_id from mem m2 where m2.gruppe = m.gruppe)
             and r.created_at >= w.w and r.created_at < w.w + 7)::int,
         (select count(*) from events e
           where e.status = 'erledigt' and e.user_id in (select account_id from mem m2 where m2.gruppe = m.gruppe)
             and e.starts_at >= w.w and e.starts_at < w.w + 7)::int
    from weeks w
    cross join mem m
    left join go_usage_sessions s on s.account_id = m.account_id and s.started_at >= w.w and s.started_at < w.w + 7
   group by m.gruppe, w.w
   order by case m.gruppe when 'Friday Circle' then 1 when 'Coachees' then 2 when 'HYROX FF' then 3 else 4 end, w.w desc;
end $function$;
grant execute on function public.go_admin_test_kpis(integer) to anon, authenticated;
