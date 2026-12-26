-- Pengumuman admin di turnamen. Jalankan sekali setelah 045. Aman diulang.
-- Disimpan di tournaments.data->'notice', jadi pemain menerimanya lewat tournament('state') yang sudah ada.
begin;
create or replace function public.tournament_announce(p_code text, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tournaments; v text := btrim(coalesce(p_text, ''));
begin
  select * into t from public.tournaments x where x.code = upper(coalesce(p_code, '')) for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if not coalesce(t.owner = auth.uid(), false) then return jsonb_build_object('error', 'admin'); end if;
  if length(v) > 90 then return jsonb_build_object('error', 'cannot'); end if;
  update public.tournaments set data = case when v = '' then data - 'notice'
    else data || jsonb_build_object('notice', jsonb_build_object('id', (extract(epoch from clock_timestamp()) * 1000)::bigint, 'text', v)) end
  where code = t.code;
  return '{"ok":true}';
end $$;
revoke execute on function public.tournament_announce(text, text) from public, anon;
grant execute on function public.tournament_announce(text, text) to authenticated;
commit;
