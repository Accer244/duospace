-- Hanya membaca. Jalankan di SQL Editor Supabase. Hasil yang aman: 0 baris.
select 'tabel tanpa RLS' as masalah, relname::text as nama
from pg_class
where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity
union all
select 'anon bisa membaca tabel', relname::text
from pg_class
where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')
  and has_table_privilege('anon', oid, 'select')
union all
select 'anon bisa menjalankan fungsi', proname::text
from pg_proc
where pronamespace = 'public'::regnamespace
  and has_function_privilege('anon', oid, 'execute')
  -- public_story() sengaja terbuka untuk tamu: halaman cerita sebelum login.
  and proname <> 'public_story';
