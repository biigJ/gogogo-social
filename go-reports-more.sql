-- go-reports-more.sql — Melden auch für Profile und Events (2026-11-30)
-- go_reports gab es für Bubble-Nachrichten (go-bubble-chat.sql). Neu: Grund (reason), Arten 'profile' und 'event',
-- Admin-Liste liefert Grund und Eventtitel. Idempotent.

alter table go_reports add column if not exists reason text;

drop function if exists public.go_admin_reports();
create function public.go_admin_reports()
returns table(id uuid, kind text, target_id uuid, body text, media_url text, created_at timestamptz,
  author_id uuid, author_name text, author_photo text, author_since timestamptz, author_blocked_at timestamptz,
  author_messages bigint, author_reports bigint, reporter_name text, reason text, event_title text)
language sql stable security definer set search_path to 'public'
as $function$
  select r.id, r.kind, r.target_id, r.body, r.media_url, r.created_at,
         a.id, a.name, a.photo_url, a.created_at, a.blocked_at,
         (select count(*) from go_bubble_messages m where m.author_id = a.id),
         (select count(*) from go_reports x where x.author_id = a.id),
         rp.name, r.reason,
         (select e.title from events e where r.kind = 'event' and e.id = r.target_id)
  from go_reports r
  left join go_accounts a on a.id = r.author_id
  left join go_accounts rp on rp.id = r.reporter_id
  where go_is_admin() and r.done_at is null
  order by r.created_at desc
  limit 100;
$function$;
grant execute on function public.go_admin_reports() to anon, authenticated;
