-- DUOSPACE: perbaikan saat akun anggota dihapus lalu diganti.
-- Jalankan sekali di SQL Editor, setelah 001_auth_workspace.sql.
begin;

-- Ruang tanpa anggota dianggap tidak ada.
create or replace function public.workspace_exists() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members);
$$;

create or replace function public.create_workspace(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if exists (select 1 from public.workspace_members) then raise exception 'WORKSPACE_EXISTS'; end if;
  delete from public.workspaces where not exists
    (select 1 from public.workspace_members m where m.workspace_id = workspaces.id);
  insert into public.workspaces (name) values (btrim(p_name)) returning id into v_id;
  insert into public.workspace_members (workspace_id, user_id, slot) values (v_id, auth.uid(), 1);
  return v_id;
end $$;

-- Anggota baru mengisi slot yang kosong, bukan selalu slot 2.
create or replace function public.join_workspace(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_ws uuid; v_slot smallint;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if exists (select 1 from public.workspace_members where user_id = auth.uid()) then
    raise exception 'ALREADY_MEMBER';
  end if;
  delete from public.workspace_invites
  where code_hash = encode(sha256(convert_to(upper(btrim(p_code)), 'UTF8')), 'hex') and expires_at > now()
  returning workspace_id into v_ws;
  if v_ws is null then raise exception 'INVALID_CODE'; end if;
  select s into v_slot from unnest(array[1, 2]::smallint[]) s
  where not exists (select 1 from public.workspace_members where workspace_id = v_ws and slot = s)
  order by s limit 1;
  if v_slot is null then raise exception 'WORKSPACE_FULL'; end if;
  insert into public.workspace_members (workspace_id, user_id, slot) values (v_ws, auth.uid(), v_slot);
  return v_ws;
end $$;

commit;
