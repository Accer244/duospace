-- DUOSPACE Tahap 11-12: cerita yang bisa diedit di aplikasi + galeri kenangan.
-- Jalankan sekali di SQL Editor, setelah 011_wallets_v2.sql.
--
-- Cerita tampil PUBLIK di halaman depan (sebelum login) lewat fungsi public_story().
-- Tabel cerita tetap tertutup untuk anon; hanya fungsi itu yang boleh dipanggil tamu.
-- Galeri HANYA bisa dilihat kedua anggota.
begin;

create table public.story_settings (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  title text not null default 'Cerita Kami' check (char_length(btrim(title)) between 1 and 80),
  intro text not null default '' check (char_length(intro) <= 500),
  since date check (since is null or since between date '1900-01-01' and date '2100-12-31'),
  closing text not null default '' check (char_length(closing) <= 500)
);

create table public.story_chapters (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  chapter_date date not null check (chapter_date between date '1900-01-01' and date '2100-12-31'),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null default '' check (char_length(body) <= 3000),
  image text check (image is null or (image like 'data:image/jpeg;base64,%' and char_length(image) <= 400000)),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index story_chapters_workspace on public.story_chapters (workspace_id, chapter_date, created_at);

create table public.memories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  taken_on date not null default current_date check (taken_on between date '1900-01-01' and date '2100-12-31'),
  caption text not null default '' check (char_length(caption) <= 500),
  -- Gambar kecil untuk daftar; gambar penuh hanya diambil saat foto dibuka.
  thumb text not null check (thumb like 'data:image/jpeg;base64,%' and char_length(thumb) <= 60000),
  image text not null check (image like 'data:image/jpeg;base64,%' and char_length(image) <= 400000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index memories_workspace on public.memories (workspace_id, taken_on desc, created_at desc);

alter table public.story_settings enable row level security;
alter table public.story_chapters enable row level security;
alter table public.memories enable row level security;
revoke all on public.story_settings, public.story_chapters, public.memories from anon, authenticated;
grant select on public.story_settings to authenticated;
grant select, delete on public.story_chapters, public.memories to authenticated;
grant insert (workspace_id, title, intro, since, closing) on public.story_settings to authenticated;
grant update (title, intro, since, closing) on public.story_settings to authenticated;
grant insert (id, workspace_id, chapter_date, title, body, image) on public.story_chapters to authenticated;
grant update (chapter_date, title, body, image) on public.story_chapters to authenticated;
grant insert (id, workspace_id, taken_on, caption, thumb, image) on public.memories to authenticated;
grant update (taken_on, caption) on public.memories to authenticated;

create policy story_settings_all on public.story_settings for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy story_chapters_all on public.story_chapters for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy memories_all on public.memories for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

-- Batas jumlah agar muatan halaman depan dan galeri tetap wajar.
create function public.limit_rows() returns trigger language plpgsql set search_path = '' as $$
declare v_count integer;
begin
  if tg_table_name = 'story_chapters' then
    select count(*) into v_count from public.story_chapters where workspace_id = new.workspace_id;
    if v_count >= 60 then raise exception 'Cerita sudah penuh (maksimal 60 bab).' using errcode = 'check_violation'; end if;
  else
    select count(*) into v_count from public.memories where workspace_id = new.workspace_id;
    if v_count >= 400 then raise exception 'Galeri sudah penuh (maksimal 400 foto).' using errcode = 'check_violation'; end if;
  end if;
  return new;
end $$;
create trigger story_chapters_limit before insert on public.story_chapters for each row execute function public.limit_rows();
create trigger memories_limit before insert on public.memories for each row execute function public.limit_rows();

-- Satu catatan aktivitas per 10 menit agar unggah banyak foto tidak membanjiri Beranda.
create function public.log_memory() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not exists (
    select 1 from public.activities
    where workspace_id = new.workspace_id and actor_id = auth.uid() and kind = 'memory_created'
      and created_at > now() - interval '10 minutes'
  ) then
    insert into public.activities (workspace_id, actor_id, kind) values (new.workspace_id, auth.uid(), 'memory_created');
  end if;
  return null;
end $$;
create trigger memories_log after insert on public.memories for each row execute function public.log_memory();

-- Satu-satunya pintu untuk tamu (anon): hanya cerita, tanpa galeri atau data lain.
create function public.public_story() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', (select jsonb_build_object('title', s.title, 'intro', s.intro, 'since', s.since, 'closing', s.closing)
                 from public.story_settings s limit 1),
    'chapters', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'date', c.chapter_date, 'title', c.title, 'text', c.body, 'image', c.image)
                       order by c.chapter_date, c.created_at)
      from public.story_chapters c), '[]'::jsonb)
  )
$$;
revoke execute on function public.limit_rows(), public.log_memory() from public, anon, authenticated;
revoke execute on function public.public_story() from public;
grant execute on function public.public_story() to anon, authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.memories;
  end if;
end $$;

commit;
