-- Jawaban lempar dadu memuat hasil akhir dari trigger (jackpot, riwayat, lelang). Jalankan setelah 058, lalu 024 lagi.
-- Bila 031-054 dijalankan ulang, jalankan lagi berkas ini. Aman diulang.
begin;
do $do$
declare d text := pg_get_functiondef('public.monopoly(text,uuid,text,text)'::regprocedure);
  lama constant text := 'update public.monopoly_rooms set state = s, updated_at = now() where code = v_code;';
  baru constant text := 'update public.monopoly_rooms set state = s, updated_at = now() where code = v_code returning state into s;';
begin
  if position(lama in d) > 0 then execute replace(d, lama, baru);
  elsif position(baru in d) = 0 then raise exception 'fungsi monopoly tidak dikenali; jalankan 054 lalu ulangi 059';
  end if;
end $do$;
commit;
