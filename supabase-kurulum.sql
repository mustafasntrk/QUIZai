-- Özet & Quiz: üyeler, kullanım süresi ve yapımcı paneli
-- Supabase > SQL Editor > New query: bu dosyanın tamamını yapıştır ve Run'a bas.
-- İlk kayıt olan kullanıcı otomatik olarak YAPIMCI (yönetici) olur.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  is_admin boolean not null default false,
  blocked boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  seconds integer not null default 0
);

create table if not exists public.events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text not null,
  detail jsonb,
  at timestamptz not null default now()
);

create index if not exists sessions_user_idx on public.sessions(user_id, started_at desc);
create index if not exists events_user_idx on public.events(user_id, at desc);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, is_admin)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
          not exists (select 1 from public.profiles));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.events enable row level security;

drop policy if exists "profil okuma" on public.profiles;
create policy "profil okuma" on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists "profil yonetim" on public.profiles;
create policy "profil yonetim" on public.profiles for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "profil silme" on public.profiles;
create policy "profil silme" on public.profiles for delete using (public.is_admin() and id <> auth.uid());

drop policy if exists "oturum ekle" on public.sessions;
create policy "oturum ekle" on public.sessions for insert with check (user_id = auth.uid());
drop policy if exists "oturum guncelle" on public.sessions;
create policy "oturum guncelle" on public.sessions for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "oturum okuma" on public.sessions;
create policy "oturum okuma" on public.sessions for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "oturum silme" on public.sessions;
create policy "oturum silme" on public.sessions for delete using (public.is_admin());

drop policy if exists "olay ekle" on public.events;
create policy "olay ekle" on public.events for insert with check (user_id = auth.uid());
drop policy if exists "olay okuma" on public.events;
create policy "olay okuma" on public.events for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "olay silme" on public.events;
create policy "olay silme" on public.events for delete using (public.is_admin());

-- Yapımcı paneli için özet görünüm
create or replace view public.member_stats with (security_invoker = true) as
select p.id, p.username, p.is_admin, p.blocked, p.created_at,
  coalesce(sum(s.seconds), 0)::int as total_seconds,
  coalesce(sum(s.seconds) filter (where s.started_at >= now() - interval '7 days'), 0)::int as week_seconds,
  coalesce(sum(s.seconds) filter (where s.started_at >= date_trunc('day', now())), 0)::int as today_seconds,
  max(s.last_seen) as last_seen,
  count(s.id)::int as session_count
from public.profiles p left join public.sessions s on s.user_id = p.id
group by p.id;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.sessions, public.events to authenticated;
grant select on public.member_stats to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.is_admin() to authenticated;
