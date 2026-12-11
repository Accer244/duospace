-- DUOSPACE Tahap 6: catatan dan wishlist.
-- Jalankan sekali di SQL Editor, setelah 004_tasks_events.sql.
begin;

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 120),
  content text not null default '' check (char_length(content) <= 20000),
  category text not null default '' check (char_length(category) <= 40),
  is_private boolean not null default false,
  pinned boolean not null default false,
  -- Naik setiap isi berubah; dipakai auto-save agar tidak menimpa perubahan orang lain.
  version integer not null default 1,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notes_workspace on public.notes (workspace_id, pinned desc, updated_at desc);

create table public.wishes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  category text not null default '' check (char_length(category) <= 40),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  target_price bigint check (target_price between 0 and 1000000000000),
  image text check (image is null or (image like 'data:image/jpeg;base64,%' and char_length(image) <= 300000)),
  achieved_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index wishes_workspace on public.wishes (workspace_id, created_at desc);

alter table public.notes enable row level security;
alter table public.wishes enable row level security;
revoke all on public.notes, public.wishes from anon, authenticated;
grant select, delete on public.notes, public.wishes to authenticated;
grant insert (id, workspace_id, title, content, category, is_private) on public.notes to authenticated;
grant update (title, content, category, is_private, pinned) on public.notes to authenticated;
grant insert (workspace_id, name, description, category, priority, target_price, image) on public.wishes to authenticated;
grant update (name, description, category, priority, target_price, image, achieved_at) on public.wishes to authenticated;

-- Catatan pribadi hanya terbaca pemiliknya.
create policy notes_select on public.notes for select to authenticated
  using (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));
create policy notes_insert on public.notes for insert to authenticated
  with check (public.is_member(workspace_id) and created_by = auth.uid());
create policy notes_update on public.notes for update to authenticated
  using (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()))
  with check (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));
create policy notes_delete on public.notes for delete to authenticated
  using (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));
create policy wishes_all on public.wishes for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

create function public.touch_note() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.title, new.content, new.category, new.is_private) is distinct from (old.title, old.content, old.category, old.is_private) then
    new.version := old.version + 1;
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger notes_touch before update on public.notes for each row execute function public.touch_note();

-- Hanya catatan bersama yang masuk aktivitas.
create function public.log_note() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_private and auth.uid() is not null then
    insert into public.activities (workspace_id, actor_id, kind) values (new.workspace_id, auth.uid(), 'note_created');
  end if;
  return null;
end $$;
create trigger notes_log after insert on public.notes for each row execute function public.log_note();

create function public.log_wish() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_kind text;
begin
  if tg_op = 'INSERT' then v_kind := 'wish_created';
  elsif old.achieved_at is null and new.achieved_at is not null then v_kind := 'wish_achieved';
  end if;
  if v_kind is not null and auth.uid() is not null then
    insert into public.activities (workspace_id, actor_id, kind) values (new.workspace_id, auth.uid(), v_kind);
  end if;
  return null;
end $$;
create trigger wishes_log after insert or update on public.wishes for each row execute function public.log_wish();

revoke execute on function public.touch_note(), public.log_note(), public.log_wish() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notes, public.wishes;
  end if;
end $$;

commit;
