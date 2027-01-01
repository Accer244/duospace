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
  -- Fungsi public_* sengaja terbuka untuk tamu: halaman cerita, Favorit, PIN akses, dan obrolan umum sebelum login.
  and proname not in ('love_photos', 'promo_photos', 'public_story', 'public_favorites', 'public_favorite_image', 'public_access', 'check_access_pin', 'public_chat_list', 'public_chat_send', 'public_chat_report', 'public_chat_name_roll', 'public_chat_name_pick', 'public_chat_online', 'login_gate_status', 'login_gate_fail', 'public_terms', 'chess_room_create', 'chess_room_join', 'chess_room_state', 'chess_room_move', 'chess_room_resign', 'monopoly', 'tournament', 'tournament_lobby', 'tournament_leave', 'monopoly_react', 'ladder', 'prize_claim', 'monopoly_auction', 'game_menu', 'roulette', 'roulette_menu');
