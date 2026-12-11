-- DUOSPACE Tahap 4: aktivitas terbaru dan "terakhir aktif".
-- Jalankan sekali di SQL Editor, setelah 002_fix_slot.sql.
begin;

alter table public.profiles add column last_seen_at timestamptz;

create table public.activities (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  actor_id uuid not null references auth.users (id) on delete cascade,
  -- Tahap berikutnya menambah jenis baru lewat trigger masing-masing.
  kind text not null check (char_length(kind) between 1 and 40),
  created_at timestamptz not null default now()
);
create index activities_recent on public.activities (workspace_id, created_at desc);

alter table public.activities enable row level security;
revoke all on public.activities from anon, authenticated;
grant select on public.activities to authenticated;
-- Tidak ada izin insert: baris hanya ditulis oleh trigger, sehingga tidak bisa dipalsukan.
create policy activities_select on public.activities for select to authenticated
  using (public.is_member(workspace_id));

create function public.log_member_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.activities (workspace_id, actor_id, kind)
  values (new.workspace_id, new.user_id,
    case when (select count(*) from public.workspace_members where workspace_id = new.workspace_id) = 1
         then 'workspace_created' else 'member_joined' end);
  return new;
end $$;
create trigger on_member_added after insert on public.workspace_members
  for each row execute function public.log_member_activity();

create function public.log_profile_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_ws uuid;
begin
  select workspace_id into v_ws from public.workspace_members where user_id = new.id;
  if v_ws is null then return new; end if;
  if new.display_name is distinct from old.display_name then
    insert into public.activities (workspace_id, actor_id, kind) values (v_ws, new.id, 'name_changed');
  end if;
  if new.avatar is distinct from old.avatar then
    insert into public.activities (workspace_id, actor_id, kind) values (v_ws, new.id, 'avatar_changed');
  end if;
  return new;
end $$;
create trigger on_profile_changed after update on public.profiles
  for each row execute function public.log_profile_activity();

create function public.touch_seen() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now() where id = auth.uid();
$$;

revoke execute on function public.log_member_activity(), public.log_profile_activity(), public.touch_seen()
  from public, anon, authenticated;
grant execute on function public.touch_seen() to authenticated;

insert into public.activities (workspace_id, actor_id, kind, created_at)
select workspace_id, user_id, case when slot = 1 then 'workspace_created' else 'member_joined' end, joined_at
from public.workspace_members;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.activities;
  end if;
end $$;

commit;
