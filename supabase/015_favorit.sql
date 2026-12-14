-- DUOSPACE Tahap 13: bagian "Favorit" (foto pilihan) yang tampil PUBLIK sebelum login.
-- Jalankan sekali di SQL Editor, setelah 013_delete_wallet.sql (nomor 014 tidak dipakai di sini).
--
-- Tabel tetap tertutup untuk anon. Tamu hanya lewat dua fungsi:
--   public_favorites()          judul, kalimat pembuka, dan daftar foto kecil
--   public_favorite_image(uuid) gambar penuh SATU foto (diambil saat foto dibuka)
-- Artinya: foto yang kamu taruh di sini bisa dilihat siapa pun yang membuka alamat situs.
begin;

create table public.favorite_settings (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  title text not null default 'Favorit Ray ❤️' check (char_length(btrim(title)) between 1 and 80),
  intro text not null default '' check (char_length(intro) <= 500)
);

create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  caption text not null default '' check (char_length(caption) <= 200),
  thumb text not null check (thumb like 'data:image/jpeg;base64,%' and char_length(thumb) <= 60000),
  image text not null check (image like 'data:image/jpeg;base64,%' and char_length(image) <= 400000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index favorites_workspace on public.favorites (workspace_id, created_at desc);

alter table public.favorite_settings enable row level security;
alter table public.favorites enable row level security;
revoke all on public.favorite_settings, public.favorites from anon, authenticated;
grant select on public.favorite_settings to authenticated;
grant select, delete on public.favorites to authenticated;
grant insert (workspace_id, title, intro) on public.favorite_settings to authenticated;
grant update (title, intro) on public.favorite_settings to authenticated;
grant insert (id, workspace_id, caption, thumb, image) on public.favorites to authenticated;
grant update (caption) on public.favorites to authenticated;

create policy favorite_settings_all on public.favorite_settings for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy favorites_all on public.favorites for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

-- Batas 60 foto agar halaman depan tetap ringan.
create function public.limit_favorites() returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.favorites where workspace_id = new.workspace_id) >= 60 then
    raise exception 'Favorit sudah penuh (maksimal 60 foto).' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger favorites_limit before insert on public.favorites for each row execute function public.limit_favorites();

create function public.public_favorites() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', (select jsonb_build_object('title', s.title, 'intro', s.intro) from public.favorite_settings s limit 1),
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'caption', f.caption, 'thumb', f.thumb) order by f.created_at desc, f.id)
      from public.favorites f), '[]'::jsonb)
  )
$$;

create function public.public_favorite_image(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select f.image from public.favorites f where f.id = p_id
$$;

revoke execute on function public.limit_favorites() from public, anon, authenticated;
revoke execute on function public.public_favorites(), public.public_favorite_image(uuid) from public;
grant execute on function public.public_favorites(), public.public_favorite_image(uuid) to anon, authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.favorites;
  end if;
end $$;

commit;
