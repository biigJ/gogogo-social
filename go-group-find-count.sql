-- go-group-find-count.sql — Gruppe finden: Gründer zählt als Mitglied (Wunsch Joscha 30.11.2026)
-- Idempotent. Ersetzt go_find_group aus go-group-search.sql; Anzeige „Mittagstraining · Joscha · 2 Mitglieder“.
create or replace function public.go_find_group(p_name text)
 returns table(group_id uuid, name text, description text, owner_id uuid, owner_name text, members bigint, my_status text)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with q as (select lower(trim(p_name)) as n)
  select g.id, g.name, g.description, g.created_by, a.name,
         (select count(*) from (
            select m.account_id from group_members m where m.group_id = g.id and m.status = 'accepted'
            union
            select g.created_by where g.created_by is not null
          ) x),
         (select m.status from group_members m where m.group_id = g.id and m.account_id = go_current_account_id())
  from groups g
  cross join q
  left join go_accounts a on a.id = g.created_by
  where length(q.n) >= 2
    and (lower(g.name) = q.n or lower(g.name) like '%' || q.n || '%')
  order by (lower(g.name) = q.n) desc, g.created_at asc
  limit 5;
$function$;
