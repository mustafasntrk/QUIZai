-- QUIZai: üyelere özel rol (ör. "Karım"). Her rol yalnızca bir kişiye verilebilir.
alter table public.profiles add column if not exists rol text;
create unique index if not exists profiles_rol_tek on public.profiles (lower(rol)) where rol is not null;

create or replace view public.member_stats with (security_invoker = true) as
select p.id, p.username, p.is_admin, p.blocked, p.created_at,
  coalesce(sum(s.seconds), 0)::int as total_seconds,
  coalesce(sum(s.seconds) filter (where s.started_at >= now() - interval '7 days'), 0)::int as week_seconds,
  coalesce(sum(s.seconds) filter (where s.started_at >= date_trunc('day', now())), 0)::int as today_seconds,
  max(s.last_seen) as last_seen,
  count(s.id)::int as session_count,
  p.rol
from public.profiles p left join public.sessions s on s.user_id = p.id
group by p.id;

grant select on public.member_stats to authenticated;
