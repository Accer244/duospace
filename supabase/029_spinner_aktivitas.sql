-- DUOSPACE Tahap 23: spinner pemilih aktivitas acak ("Bingung mau ngapain?").
-- Jalankan sekali di SQL Editor, SETELAH 028_persyaratan_5jam.sql. Sesudah itu jalankan ulang 024_cek_kesehatan.sql
-- (aman diulang) agar halaman Cek kesehatan ikut memeriksa tabel ini.
--
-- Daftar aktivitas dibuat sendiri oleh kalian berdua dan dibaca berdua; tidak ada isi bawaan di database.
-- Siapa pun dari kalian boleh menambah, mengubah, mematikan sementara, atau menghapus satu aktivitas.
-- Batas 20 aktivitas per ruang supaya roda tetap terbaca.
begin;

create table public.activity_options (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  -- false = tetap ada di daftar tetapi tidak ikut diputar.
  enabled boolean not null default true,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
-- Nama yang sama (tanpa membedakan huruf besar atau kecil) tidak boleh dobel dalam satu ruang.
create unique index activity_options_title_uq on public.activity_options (workspace_id, lower(btrim(title)));
create index activity_options_workspace on public.activity_options (workspace_id, created_at);

alter table public.activity_options enable row level security;
revoke all on public.activity_options from anon, authenticated;
grant select, delete on public.activity_options to authenticated;
grant insert (workspace_id, title) on public.activity_options to authenticated;
grant update (title, enabled) on public.activity_options to authenticated;

create policy activity_options_select on public.activity_options for select to authenticated
  using (public.is_member(workspace_id));
create policy activity_options_insert on public.activity_options for insert to authenticated
  with check (
    public.is_member(workspace_id) and created_by = auth.uid()
    and (select count(*) from public.activity_options o where o.workspace_id = activity_options.workspace_id) < 20
  );
create policy activity_options_update on public.activity_options for update to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy activity_options_delete on public.activity_options for delete to authenticated
  using (public.is_member(workspace_id));

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.activity_options;
  end if;
end $$;

commit;
