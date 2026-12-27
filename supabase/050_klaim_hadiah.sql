-- Klaim hadiah juara turnamen (Robux). Jalankan setelah 049, lalu ulangi 024.
-- Data klaim disimpan terpisah karena turnamen lama dihapus otomatis setelah 1 hari.
begin;
create table if not exists public.prize_claims (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  tour_code text not null,
  token uuid not null,
  game text not null,
  player text not null,
  robux int not null,
  terms text not null,
  deadline timestamptz not null,
  claim_code text not null,
  roblox text,
  sent boolean not null default false,
  created_at timestamptz not null default now(),
  unique (tour_code, token)
);
alter table public.prize_claims enable row level security;
revoke all on public.prize_claims from public, anon, authenticated;

-- Buat (atau perbarui, selama belum diisi) baris klaim untuk juara.
create or replace function public.prize_ensure(p_code text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tournaments; n int; v jsonb;
begin
  select * into t from public.tournaments x where x.code = p_code;
  if not found or t.data->>'status' <> 'done' or not t.data ? 'prize' or t.owner is null then return; end if;
  n := (t.data->>'champion')::int; v := t.data->'prize';
  insert into public.prize_claims as c (owner, tour_code, token, game, player, robux, terms, deadline, claim_code)
  values (t.owner, t.code, t.tokens[n + 1], coalesce(t.data->>'game', 'monopoli'), t.data->'players'->>n, (v->>'robux')::int, v->>'terms',
    now() + make_interval(hours => (v->>'hours')::int), upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)))
  on conflict (tour_code, token) do update set robux = excluded.robux, terms = excluded.terms, deadline = excluded.deadline where c.roblox is null;
end $$;
revoke execute on function public.prize_ensure(text) from public, anon, authenticated;

create or replace function public.prize_hook() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.data->>'status' = 'done' and old.data->>'status' <> 'done' then perform public.prize_ensure(new.code); end if;
  if new.data->>'status' = 'cancelled' then delete from public.prize_claims c where c.tour_code = new.code and c.owner = new.owner and not c.sent; end if;
  return new;
end $$;
revoke execute on function public.prize_hook() from public, anon, authenticated;
drop trigger if exists prize_hook on public.tournaments;
create trigger prize_hook after update on public.tournaments for each row execute function public.prize_hook();

-- Admin mengatur hadiah. p_robux 0 = tanpa hadiah.
create or replace function public.tournament_prize(p_code text, p_robux int, p_terms text, p_hours int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tournaments; v_terms text := btrim(coalesce(p_terms, ''));
begin
  select * into t from public.tournaments x where x.code = upper(coalesce(p_code, '')) for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if not coalesce(t.owner = auth.uid(), false) then return jsonb_build_object('error', 'admin'); end if;
  if t.data->>'status' = 'cancelled' then return jsonb_build_object('error', 'cancelled'); end if;
  -- juara sudah mengisi klaim: hadiah tidak boleh diubah lagi
  if exists (select 1 from public.prize_claims c where c.tour_code = t.code and c.owner = t.owner and c.roblox is not null and c.created_at >= t.created_at) then
    return jsonb_build_object('error', 'cannot');
  end if;
  if coalesce(p_robux, 0) = 0 then
    update public.tournaments set data = data - 'prize' where code = t.code;
    delete from public.prize_claims c where c.tour_code = t.code and c.owner = t.owner and c.roblox is null;
    return jsonb_build_object('ok', true);
  end if;
  if p_robux not between 1 and 1000000 or coalesce(p_hours, 0) not between 1 and 720 or char_length(v_terms) > 500 then return jsonb_build_object('error', 'prize'); end if;
  update public.tournaments set data = data || jsonb_build_object('prize', jsonb_build_object('robux', p_robux, 'terms', v_terms, 'hours', p_hours)) where code = t.code;
  perform public.prize_ensure(t.code);
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.tournament_prize(text, int, text, int) from public, anon;
grant execute on function public.tournament_prize(text, int, text, int) to authenticated;

-- Juara melihat (p_roblox kosong) atau mengisi klaim; dikenali dari token rahasia perangkatnya.
create or replace function public.prize_claim(p_code text, p_token uuid, p_roblox text default null, p_agree boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.prize_claims; v text := btrim(coalesce(p_roblox, ''));
begin
  select * into r from public.prize_claims c where c.tour_code = upper(coalesce(p_code, '')) and c.token = p_token for update;
  if not found then return jsonb_build_object('error', 'none'); end if;
  if p_roblox is not null then
    if r.sent then return jsonb_build_object('error', 'sent'); end if;
    if now() > r.deadline then return jsonb_build_object('error', 'expired'); end if;
    if not coalesce(p_agree, false) then return jsonb_build_object('error', 'agree'); end if;
    -- aturan username Roblox: 3-20 huruf/angka, paling banyak satu garis bawah di tengah
    if char_length(v) not between 3 and 20 or v !~ '^[A-Za-z0-9]+(_[A-Za-z0-9]+)?$' then return jsonb_build_object('error', 'username'); end if;
    update public.prize_claims set roblox = v where id = r.id;
    r.roblox := v;
  end if;
  return jsonb_build_object('player', r.player, 'robux', r.robux, 'terms', r.terms, 'deadline', floor(extract(epoch from r.deadline)),
    'claim_code', r.claim_code, 'roblox', r.roblox, 'sent', r.sent, 'expired', now() > r.deadline);
end $$;
revoke execute on function public.prize_claim(text, uuid, text, boolean) from public;
grant execute on function public.prize_claim(text, uuid, text, boolean) to anon, authenticated;

create or replace function public.prize_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'code', c.tour_code, 'game', c.game, 'player', c.player, 'robux', c.robux,
    'claim_code', c.claim_code, 'roblox', c.roblox, 'sent', c.sent, 'deadline', floor(extract(epoch from c.deadline)), 'expired', now() > c.deadline,
    'created', floor(extract(epoch from c.created_at))) order by c.created_at desc), '[]'::jsonb)
  from public.prize_claims c where c.owner = auth.uid()
$$;
revoke execute on function public.prize_list() from public, anon;
grant execute on function public.prize_list() to authenticated;

-- p_sent null = hapus data klaim.
create or replace function public.prize_mark(p_id uuid, p_sent boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_sent is null then delete from public.prize_claims c where c.id = p_id and c.owner = auth.uid();
  else update public.prize_claims c set sent = p_sent where c.id = p_id and c.owner = auth.uid(); end if;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.prize_mark(uuid, boolean) from public, anon;
grant execute on function public.prize_mark(uuid, boolean) to authenticated;
commit;
