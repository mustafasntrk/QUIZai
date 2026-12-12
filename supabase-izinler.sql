-- Özet & Quiz: tablo izinleri (kurulum dosyasından sonra bir kez çalıştır)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.sessions, public.events to authenticated;
grant select on public.member_stats to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.is_admin() to authenticated;
