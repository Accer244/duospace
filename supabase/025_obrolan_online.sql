-- DUOSPACE Tahap 21: jumlah pengunjung yang sedang membuka situs, tampil di obrolan umum.
-- Jalankan sekali di SQL Editor, SETELAH 024_cek_kesehatan.sql, lalu jalankan ulang 024 (sudah aman diulang)
-- supaya halaman Cek kesehatan mengenali fungsi baru ini sebagai fungsi tamu yang sah.
--
-- Cara kerja: setiap perangkat yang membuka halaman publik (tab terlihat) memanggil public_chat_online() tiap
-- beberapa detik. Fungsi mencatat "terakhir terlihat" perangkat itu lalu mengembalikan jumlah perangkat yang
-- terlihat dalam 35 detik terakhir. Tab yang ditutup atau disembunyikan hilang dari hitungan dalam setengah menit.
-- Yang disimpan hanya hash perangkat dan hash jaringan, tidak ada nama, pesan, atau alamat IP asli.
-- Satu jaringan dihitung paling banyak 5 perangkat supaya angka tidak bisa digelembungkan dengan skrip.
begin;

create table if not exists public.public_chat_online (
  device_hash text primary key,
  ip_hash text,
  seen_at timestamptz not null default now()
);
create index if not exists public_chat_online_seen_idx on public.public_chat_online (seen_at);
alter table public.public_chat_online enable row level security;
revoke all on public.public_chat_online from anon, authenticated;

create or replace function public.public_chat_online(p_device text default null) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_dev text := public.chat_device(p_device);
  v_ip text := public.chat_visitor();
  v_n int;
begin
  if v_dev is not null then
    -- Perangkat baru dari jaringan yang sudah penuh (5 perangkat aktif) tidak ikut dihitung.
    if exists (select 1 from public.public_chat_online o where o.device_hash = v_dev)
       or v_ip = '?'
       or (select count(*) from public.public_chat_online o where o.ip_hash = v_ip and o.seen_at > now() - interval '35 seconds') < 5 then
      -- Tulis ulang paling sering tiap 10 detik per perangkat supaya polling cepat tidak membebani database.
      insert into public.public_chat_online as t (device_hash, ip_hash, seen_at) values (v_dev, v_ip, now())
      on conflict (device_hash) do update set seen_at = now(), ip_hash = excluded.ip_hash
        where t.seen_at < now() - interval '10 seconds';
    end if;
    -- Catatan: Supabase memakai pg-safeupdate, jadi DELETE selalu memakai WHERE.
    if random() < 0.05 then
      delete from public.public_chat_online where seen_at < now() - interval '1 hour';
    end if;
  end if;
  select count(*)::int into v_n from public.public_chat_online o where o.seen_at > now() - interval '35 seconds';
  return v_n;
end $$;

revoke execute on function public.public_chat_online(text) from public, anon, authenticated;
grant execute on function public.public_chat_online(text) to anon, authenticated;

commit;
