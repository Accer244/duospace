-- DUOSPACE Tahap 3: profil, workspace dua anggota, undangan, RLS.
-- Jalankan sekali di Supabase Dashboard > SQL Editor.
begin;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  avatar text check (avatar is null or (avatar like 'data:image/jpeg;base64,%' and char_length(avatar) <= 150000)),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  -- Hanya boleh ada satu workspace di seluruh database.
  singleton boolean not null default true unique check (singleton),
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  -- slot 1 atau 2 + unique = maksimal dua anggota, aman dari race condition.
  slot smallint not null check (slot in (1, 2)),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id),
  unique (workspace_id, slot)
);

create table public.workspace_invites (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null
);

create function public.is_member(p_workspace uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members
                 where workspace_id = p_workspace and user_id = auth.uid());
$$;

create function public.shares_workspace(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members a
                 join public.workspace_members b using (workspace_id)
                 where a.user_id = auth.uid() and b.user_id = p_user);
$$;

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invites enable row level security;

revoke all on public.profiles, public.workspaces, public.workspace_members, public.workspace_invites from anon, authenticated;
grant select on public.profiles, public.workspaces, public.workspace_members to authenticated;
grant update (display_name, avatar, updated_at) on public.profiles to authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_workspace(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy workspaces_select on public.workspaces for select to authenticated
  using (public.is_member(id));
create policy members_select on public.workspace_members for select to authenticated
  using (public.is_member(workspace_id));
-- workspace_invites sengaja tanpa policy: hanya diakses lewat fungsi di bawah.

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(left(split_part(coalesce(new.email, ''), '@', 1), 40), ''), 'Pengguna'))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Akun yang sudah dibuat sebelum skrip ini dijalankan.
insert into public.profiles (id, display_name)
select id, coalesce(nullif(left(split_part(coalesce(email, ''), '@', 1), 40), ''), 'Pengguna') from auth.users
on conflict (id) do nothing;

create function public.workspace_exists() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspaces);
$$;

create function public.create_workspace(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if exists (select 1 from public.workspaces) then raise exception 'WORKSPACE_EXISTS'; end if;
  insert into public.workspaces (name) values (btrim(p_name)) returning id into v_id;
  insert into public.workspace_members (workspace_id, user_id, slot) values (v_id, auth.uid(), 1);
  return v_id;
end $$;

-- Kode hanya dikembalikan sekali; yang disimpan hanya hash. Kode lama otomatis hangus.
create function public.create_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare v_ws uuid; v_code text;
begin
  select workspace_id into v_ws from public.workspace_members where user_id = auth.uid();
  if v_ws is null then raise exception 'NOT_MEMBER'; end if;
  if (select count(*) from public.workspace_members where workspace_id = v_ws) >= 2 then
    raise exception 'WORKSPACE_FULL';
  end if;
  v_code := upper(left(replace(gen_random_uuid()::text, '-', ''), 10));
  insert into public.workspace_invites (workspace_id, code_hash, expires_at)
  values (v_ws, encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), now() + interval '24 hours')
  on conflict (workspace_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at;
  return v_code;
end $$;

create function public.join_workspace(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_ws uuid;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if exists (select 1 from public.workspace_members where user_id = auth.uid()) then
    raise exception 'ALREADY_MEMBER';
  end if;
  -- delete ... returning: kode sekali pakai, dua permintaan bersamaan hanya satu yang lolos.
  delete from public.workspace_invites
  where code_hash = encode(sha256(convert_to(upper(btrim(p_code)), 'UTF8')), 'hex') and expires_at > now()
  returning workspace_id into v_ws;
  if v_ws is null then raise exception 'INVALID_CODE'; end if;
  if (select count(*) from public.workspace_members where workspace_id = v_ws) >= 2 then
    raise exception 'WORKSPACE_FULL';
  end if;
  insert into public.workspace_members (workspace_id, user_id, slot) values (v_ws, auth.uid(), 2);
  return v_ws;
end $$;

revoke execute on function public.is_member(uuid), public.shares_workspace(uuid), public.handle_new_user(),
  public.workspace_exists(), public.create_workspace(text), public.create_invite(), public.join_workspace(text)
  from public, anon, authenticated;
grant execute on function public.is_member(uuid), public.shares_workspace(uuid), public.workspace_exists(),
  public.create_workspace(text), public.create_invite(), public.join_workspace(text) to authenticated;

commit;
