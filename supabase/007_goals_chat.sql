-- DUOSPACE Tahap 8: target, kebiasaan, dan obrolan.
-- Jalankan sekali di SQL Editor, setelah 006_money.sql.
begin;

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  -- once = target sekali selesai; lainnya = kebiasaan berulang.
  cadence text not null default 'once' check (cadence in ('once', 'daily', 'weekly', 'monthly')),
  -- Hanya untuk target sekali: nominal yang dikumpulkan (Rupiah).
  target_amount bigint check (target_amount between 1 and 1000000000000),
  deadline date,
  is_private boolean not null default false,
  achieved_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (target_amount is null or cadence = 'once')
);
create index goals_workspace on public.goals (workspace_id, created_at desc);

-- Satu baris = satu centang kebiasaan, atau satu setoran bila amount terisi.
create table public.goal_logs (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  logged_on date not null,
  amount bigint check (amount between 1 and 1000000000000),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index goal_logs_goal on public.goal_logs (goal_id, logged_on desc);
-- Centang kebiasaan tidak boleh ganda pada hari yang sama oleh orang yang sama.
create unique index goal_logs_one_check on public.goal_logs (goal_id, logged_on, created_by) where amount is null;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index messages_recent on public.messages (workspace_id, created_at desc);

alter table public.goals enable row level security;
alter table public.goal_logs enable row level security;
alter table public.messages enable row level security;
revoke all on public.goals, public.goal_logs, public.messages from anon, authenticated;
grant select, delete on public.goals, public.goal_logs, public.messages to authenticated;
grant insert (workspace_id, title, description, cadence, target_amount, deadline, is_private) on public.goals to authenticated;
grant update (title, description, target_amount, deadline, is_private, achieved_at) on public.goals to authenticated;
grant insert (goal_id, workspace_id, logged_on, amount) on public.goal_logs to authenticated;
grant insert (id, workspace_id, body) on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;

-- Target pribadi hanya terlihat pemiliknya.
create policy goals_select on public.goals for select to authenticated
  using (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));
create policy goals_insert on public.goals for insert to authenticated
  with check (public.is_member(workspace_id) and created_by = auth.uid());
create policy goals_update on public.goals for update to authenticated
  using (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()))
  with check (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));
create policy goals_delete on public.goals for delete to authenticated
  using (public.is_member(workspace_id) and (not is_private or created_by = auth.uid()));

-- Log mengikuti keterlihatan targetnya (subquery tunduk pada RLS goals).
create policy goal_logs_select on public.goal_logs for select to authenticated
  using (public.is_member(workspace_id) and exists (select 1 from public.goals g where g.id = goal_id and g.workspace_id = goal_logs.workspace_id));
create policy goal_logs_insert on public.goal_logs for insert to authenticated
  with check (public.is_member(workspace_id) and created_by = auth.uid()
    and exists (select 1 from public.goals g where g.id = goal_id and g.workspace_id = goal_logs.workspace_id));
create policy goal_logs_delete on public.goal_logs for delete to authenticated
  using (public.is_member(workspace_id) and created_by = auth.uid());

create policy messages_select on public.messages for select to authenticated
  using (public.is_member(workspace_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (public.is_member(workspace_id) and sender_id = auth.uid());
-- Hanya penerima yang menandai terbaca; pengirim tidak bisa mengubah pesannya.
create policy messages_read on public.messages for update to authenticated
  using (public.is_member(workspace_id) and sender_id <> auth.uid())
  with check (public.is_member(workspace_id) and sender_id <> auth.uid());
create policy messages_delete on public.messages for delete to authenticated
  using (public.is_member(workspace_id) and sender_id = auth.uid());

-- Hanya target bersama yang masuk aktivitas.
create function public.log_goal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_kind text;
begin
  if new.is_private or auth.uid() is null then return null; end if;
  if tg_op = 'INSERT' then v_kind := 'goal_created';
  elsif old.achieved_at is null and new.achieved_at is not null then v_kind := 'goal_achieved';
  end if;
  if v_kind is not null then
    insert into public.activities (workspace_id, actor_id, kind) values (new.workspace_id, auth.uid(), v_kind);
  end if;
  return null;
end $$;
create trigger goals_log after insert or update on public.goals for each row execute function public.log_goal();
revoke execute on function public.log_goal() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.goals, public.goal_logs, public.messages;
  end if;
end $$;

commit;
