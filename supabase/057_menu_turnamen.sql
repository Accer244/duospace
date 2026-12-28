-- Sembunyikan/tampilkan "Gabung turnamen" di /game. Jalankan setelah 056, lalu 024 lagi.
begin;
alter table public.front_hidden add column if not exists join_tour boolean not null default false;
-- membaca boleh siapa saja; mengubah hanya anggota
create or replace function public.game_menu(p_hide boolean default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_hide is not null then
    if not exists (select 1 from public.workspace_members w where w.user_id = auth.uid()) then return jsonb_build_object('error', 'admin'); end if;
    update public.front_hidden set join_tour = p_hide where id;
  end if;
  return (select jsonb_build_object('hide_tour', join_tour) from public.front_hidden);
end $$;
revoke execute on function public.game_menu(boolean) from public;
grant execute on function public.game_menu(boolean) to anon, authenticated;
commit;
