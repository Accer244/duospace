-- Foto di mobil promosi Galatama, dipilih anggota dari Cerita Kami dan Favorit.
-- Jalankan setelah 060. Aman diulang.
begin;
create table if not exists public.promo_photos (
  chapter_id uuid unique references public.story_chapters (id) on delete cascade,
  favorite_id uuid unique references public.favorites (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(chapter_id, favorite_id) = 1)
);
alter table public.promo_photos enable row level security;
revoke all on public.promo_photos from anon, authenticated;

-- tamu: foto dari bagian yang disembunyikan (056) tidak dikirim
create or replace function public.promo_photos() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select exists (select 1 from public.workspace_members w where w.user_id = auth.uid()) as member)
  select coalesce(jsonb_agg(x.image order by x.created_at, x.image), '[]'::jsonb) from (
    select p.created_at, c.image from public.promo_photos p
      join public.story_chapters c on c.id = p.chapter_id, public.front_hidden h, me
      where c.image is not null and (me.member or not h.story)
    union all
    select p.created_at, f.image from public.promo_photos p
      join public.favorites f on f.id = p.favorite_id, public.front_hidden h, me
      where me.member or not h.favorites
  ) x
$$;

-- anggota: tanpa argumen = daftar pilihan; dengan argumen = centang / hapus centang (maksimal 4)
create or replace function public.promo_photo_pick(p_id uuid default null, p_on boolean default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_story boolean; v_fav boolean;
begin
  if not exists (select 1 from public.workspace_members w where w.user_id = auth.uid()) then return jsonb_build_object('error', 'member'); end if;
  if p_id is not null then
    lock table public.promo_photos in exclusive mode;
    if not coalesce(p_on, false) then
      delete from public.promo_photos p where (p.chapter_id = p_id and exists (select 1 from public.story_chapters c where c.id = p_id and public.is_member(c.workspace_id)))
        or (p.favorite_id = p_id and exists (select 1 from public.favorites f where f.id = p_id and public.is_member(f.workspace_id)));
    elsif not exists (select 1 from public.promo_photos p where p.chapter_id = p_id or p.favorite_id = p_id) then
      v_story := exists (select 1 from public.story_chapters c where c.id = p_id and c.image is not null and public.is_member(c.workspace_id));
      v_fav := exists (select 1 from public.favorites f where f.id = p_id and public.is_member(f.workspace_id));
      if not v_story and not v_fav then return jsonb_build_object('error', 'none'); end if;
      if (select count(*) from public.promo_photos) >= 4 then return jsonb_build_object('error', 'full'); end if;
      insert into public.promo_photos (chapter_id, favorite_id) values (case when v_story then p_id end, case when v_fav then p_id end);
    end if;
  end if;
  return jsonb_build_object('ids', coalesce((select jsonb_agg(coalesce(p.chapter_id, p.favorite_id)) from public.promo_photos p), '[]'::jsonb));
end $$;
revoke execute on function public.promo_photo_pick(uuid, boolean) from public, anon;
grant execute on function public.promo_photo_pick(uuid, boolean) to authenticated;
grant execute on function public.promo_photos() to anon, authenticated;
commit;
