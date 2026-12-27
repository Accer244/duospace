-- Simulasi juara turnamen untuk admin. Jalankan setelah 050.
begin;
-- p_clear = true: hanya menghapus data simulasi milik admin ini.
create or replace function public.tournament_simulate(p_robux int default 1, p_clear boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_code text; v_token uuid := gen_random_uuid(); abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if not exists (select 1 from public.workspace_members w where w.user_id = auth.uid()) then return jsonb_build_object('error', 'admin'); end if;
  if not p_clear and coalesce(p_robux, 0) not between 1 and 1000000 then return jsonb_build_object('error', 'prize'); end if;
  -- simulasi lama dibuang dulu, turnamen asli tidak disentuh
  delete from public.prize_claims c where c.owner = auth.uid() and c.player = 'SIMULASI Juara' and c.terms = 'Uji coba, tidak ada Robux yang dikirim';
  delete from public.tournaments t where t.owner = auth.uid() and t.data ? 'sim';
  if p_clear then return jsonb_build_object('ok', true); end if;
  select string_agg(substr(abc, 1 + floor(random() * 32)::int, 1), '') into v_code from generate_series(1, 6);
  insert into public.tournaments (code, owner, tokens, data) values (v_code, auth.uid(), array[v_token, gen_random_uuid()],
    jsonb_build_object('sim', true, 'game', 'catur', 'players', jsonb_build_array('SIMULASI Juara', 'SIMULASI Lawan'), 'matches', '[]'::jsonb, 'round', 1, 'status', 'run',
      'prize', jsonb_build_object('robux', p_robux, 'terms', 'Uji coba, tidak ada Robux yang dikirim', 'hours', 1)));
  -- menjadi 'done' lewat update, supaya pemicu klaim asli (050) ikut teruji
  update public.tournaments set data = data || '{"status":"done","champion":0}' where code = v_code;
  return jsonb_build_object('code', v_code, 'token', v_token);
end $$;
revoke execute on function public.tournament_simulate(int, boolean) from public, anon;
grant execute on function public.tournament_simulate(int, boolean) to authenticated;
commit;
