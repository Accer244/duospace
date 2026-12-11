-- DUOSPACE Tahap 5: tugas, riwayat status, agenda.
-- Jalankan sekali di SQL Editor, setelah 003_dashboard.sql.
begin;

create function public.is_workspace_user(p_workspace uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member(p_workspace) and exists
    (select 1 from public.workspace_members where workspace_id = p_workspace and user_id = p_user);
$$;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  category text not null default '' check (char_length(category) <= 40),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  assignee_id uuid references auth.users (id) on delete set null,
  due_date date,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_workspace on public.tasks (workspace_id, status, due_date);

create table public.task_history (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  from_status text,
  to_status text not null,
  created_at timestamptz not null default now()
);
create index task_history_task on public.task_history (task_id, id desc);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  category text not null default '' check (char_length(category) <= 40),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reminder_minutes integer check (reminder_minutes in (0, 10, 30, 60, 1440)),
  is_private boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (ends_at >= starts_at)
);
create index events_range on public.events (workspace_id, starts_at);

alter table public.tasks enable row level security;
alter table public.task_history enable row level security;
alter table public.events enable row level security;
revoke all on public.tasks, public.task_history, public.events from anon, authenticated;
grant select, delete on public.tasks, public.events to authenticated;
grant select on public.task_history to authenticated;
-- Kolom pembuat dan workspace tidak bisa dipalsukan atau dipindahkan.
grant insert (workspace_id, title, description, category, status, priority, assignee_id, due_date) on public.tasks to authenticated;
grant update (title, description, category, status, priority, assignee_id, due_date) on public.tasks to authenticated;
grant insert (workspace_id, title, description, category, starts_at, ends_at, reminder_minutes, is_private) on public.events to authenticated;
grant update (title, description, category, starts_at, ends_at, reminder_minutes, is_private) on public.events to authenticated;

create policy tasks_select on public.tasks for select to authenticated using (public.is_member(workspace_id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (public.is_member(workspace_id) and (assignee_id is null or public.is_workspace_user(workspace_id, assignee_id)));
create policy tasks_update on public.tasks for update to authenticated
  using (public.is_member(workspace_id))
  with check (public.is_member(workspace_id) and (assignee_id is null or public.is_workspace_user(workspace_id, assignee_id)));
create policy tasks_delete on public.tasks for delete to authenticated using (public.is_member(workspace_id));
create policy history_select on public.task_history for select to authenticated using (public.is_member(workspace_id));

-- Agenda pribadi hanya terlihat dan bisa diubah pembuatnya.
create policy events_select on public.events for select to authenticated
  using (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));
create policy events_insert on public.events for insert to authenticated
  with check (public.is_member(workspace_id) and created_by = auth.uid());
create policy events_update on public.events for update to authenticated
  using (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()))
  with check (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));
create policy events_delete on public.events for delete to authenticated
  using (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));

create function public.touch_task() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger tasks_touch before update on public.tasks for each row execute function public.touch_task();

create function public.log_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.tasks; v_kind text;
begin
  if tg_op = 'DELETE' then r := old; v_kind := 'task_deleted';
  else
    r := new;
    if tg_op = 'INSERT' or new.status is distinct from old.status then
      insert into public.task_history (task_id, workspace_id, actor_id, from_status, to_status)
      values (new.id, new.workspace_id, auth.uid(), case when tg_op = 'UPDATE' then old.status end, new.status);
    end if;
    if tg_op = 'INSERT' then v_kind := 'task_created';
    elsif new.status = 'done' and old.status <> 'done' then v_kind := 'task_completed';
    end if;
  end if;
  -- Saat ruang atau akun dihapus tidak ada yang dicatat.
  if v_kind is not null and auth.uid() is not null
     and exists (select 1 from public.workspaces where id = r.workspace_id) then
    insert into public.activities (workspace_id, actor_id, kind) values (r.workspace_id, auth.uid(), v_kind);
  end if;
  return null;
end $$;
create trigger tasks_log after insert or update or delete on public.tasks
  for each row execute function public.log_task();

-- Agenda pribadi sengaja tidak dicatat di aktivitas.
create function public.log_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.events;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if not r.is_private and auth.uid() is not null
     and exists (select 1 from public.workspaces where id = r.workspace_id) then
    insert into public.activities (workspace_id, actor_id, kind)
    values (r.workspace_id, auth.uid(), case tg_op when 'INSERT' then 'event_created' when 'UPDATE' then 'event_updated' else 'event_deleted' end);
  end if;
  return null;
end $$;
create trigger events_log after insert or update or delete on public.events
  for each row execute function public.log_event();

revoke execute on function public.is_workspace_user(uuid, uuid), public.touch_task(), public.log_task(), public.log_event()
  from public, anon, authenticated;
grant execute on function public.is_workspace_user(uuid, uuid) to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.tasks, public.events;
  end if;
end $$;

commit;
