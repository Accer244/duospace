-- Rolet tampil di /game hanya selama admin membuka meja. Jalankan setelah 063.
begin;
alter table public.roulette_tables alter column open set default false;
update public.roulette_tables set open = false;
create or replace function public.roulette_menu() returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.roulette_tables where open) $$;
revoke execute on function public.roulette_menu() from public;
grant execute on function public.roulette_menu() to anon, authenticated;
commit;
