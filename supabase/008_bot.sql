-- DUOSPACE: bot obrolan. Jalankan sekali di SQL Editor, setelah 007_goals_chat.sql.
begin;

-- Pesan bot tidak punya pengirim akun.
alter table public.messages alter column sender_id drop not null;
alter table public.messages add column is_bot boolean not null default false;
-- Satu pesan hanya dibalas sekali, walau fungsi dipanggil dua kali.
alter table public.messages add column reply_to uuid references public.messages (id) on delete set null;
create unique index messages_one_reply on public.messages (reply_to) where reply_to is not null;
alter table public.messages add constraint messages_bot_shape check (is_bot or sender_id is not null);

-- Pengguna tidak punya izin menulis is_bot / reply_to / sender_id palsu:
-- grant insert tetap hanya (id, workspace_id, body); kebijakan insert mewajibkan sender_id = auth.uid().
-- Pesan bot ditulis fungsi server dengan service role.

-- Anggota boleh menghapus pesan bot; pesan manusia tetap hanya oleh pengirimnya.
drop policy messages_delete on public.messages;
create policy messages_delete on public.messages for delete to authenticated
  using (public.is_member(workspace_id) and (sender_id = auth.uid() or is_bot));

commit;
