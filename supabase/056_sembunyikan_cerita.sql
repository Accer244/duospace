-- Sembunyikan "Cerita Kami" / "Favorit" dari halaman depan. Jalankan setelah 055.
-- Bila 012 atau 015 dijalankan ulang, jalankan lagi berkas ini.
begin;
create table if not exists public.front_hidden (id boolean primary key default true check (id), story boolean not null default false, favorites boolean not null default false);
alter table public.front_hidden enable row level security;
revoke all on public.front_hidden from anon, authenticated;
insert into public.front_hidden (id) values (true) on conflict do nothing;

create or replace function public.front_visibility(p_story boolean default null, p_favorites boolean default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workspace_members w where w.user_id = auth.uid()) then return jsonb_build_object('error', 'member'); end if;
  update public.front_hidden set story = coalesce(p_story, story), favorites = coalesce(p_favorites, favorites) where id;
  return (select jsonb_build_object('story', story, 'favorites', favorites) from public.front_hidden);
end $$;
revoke execute on function public.front_visibility(boolean, boolean) from public, anon;
grant execute on function public.front_visibility(boolean, boolean) to authenticated;

-- tamu tidak menerima data yang disembunyikan; anggota tetap menerima, plus tanda 'hidden'
create or replace function public.public_story() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when h.story and not exists (select 1 from public.workspace_members w where w.user_id = auth.uid())
    then jsonb_build_object('hidden', true)
    else jsonb_build_object('hidden', h.story,
      'settings', (select jsonb_build_object('title', s.title, 'intro', s.intro, 'since', s.since, 'closing', s.closing) from public.story_settings s limit 1),
      'chapters', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'date', c.chapter_date, 'title', c.title, 'text', c.body, 'image', c.image)
        order by c.chapter_date, c.created_at) from public.story_chapters c), '[]'::jsonb))
    end
  from public.front_hidden h
$$;
create or replace function public.public_favorites() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when h.favorites then jsonb_build_object('settings', null, 'photos', '[]'::jsonb)
    else jsonb_build_object(
      'settings', (select jsonb_build_object('title', s.title, 'intro', s.intro) from public.favorite_settings s limit 1),
      'photos', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'caption', f.caption, 'thumb', f.thumb) order by f.created_at desc, f.id)
        from public.favorites f), '[]'::jsonb))
    end
  from public.front_hidden h
$$;
create or replace function public.public_favorite_image(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select f.image from public.favorites f, public.front_hidden h where f.id = p_id and not h.favorites
$$;
commit;
