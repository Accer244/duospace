-- DUOSPACE Tahap 14: notifikasi push (agenda, tenggat tugas, obrolan baru).
-- Jalankan sekali di SQL Editor, setelah 015_favorit.sql. Jadwal pengirim ada di 016b_push_jadwal.sql.
--
-- Isi:
--   push_subscriptions  satu baris per perangkat yang mengaktifkan notifikasi (milik pemakainya sendiri)
--   push_log            catatan notifikasi yang sudah dikirim, agar tidak ganda (tertutup untuk semua pemakai)
--   claim_notifications()  memilih notifikasi yang jatuh tempo SEKARANG dan menandainya terkirim.
--                          Hanya bisa dipanggil oleh service_role (Edge Function), bukan oleh browser.
begin;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) between 20 and 2000 and endpoint like 'https://%'),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth_key text not null check (char_length(auth_key) between 8 and 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);

create table public.push_log (
  kind text not null,
  ref text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (kind, ref, user_id)
);
create index push_log_sent on public.push_log (sent_at);

alter table public.push_subscriptions enable row level security;
alter table public.push_log enable row level security;
revoke all on public.push_subscriptions, public.push_log from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant insert (workspace_id, endpoint, p256dh, auth_key) on public.push_subscriptions to authenticated;
grant select, delete on public.push_subscriptions to service_role;
grant select, insert, delete on public.push_log to service_role;

create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid() and public.is_member(workspace_id))
  with check (user_id = auth.uid() and public.is_member(workspace_id));

-- Maksimal 10 perangkat per orang.
create function public.limit_push_subscriptions() returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.push_subscriptions where user_id = new.user_id) >= 10 then
    raise exception 'Terlalu banyak perangkat terdaftar (maksimal 10).' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger push_subscriptions_limit before insert on public.push_subscriptions
  for each row execute function public.limit_push_subscriptions();

create function public.claim_notifications(p_now timestamptz default now())
returns table (n_user uuid, n_endpoint text, n_p256dh text, n_auth text, n_title text, n_body text, n_path text, n_tag text)
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (p_now at time zone 'Asia/Jakarta')::date;
  v_hour int := extract(hour from p_now at time zone 'Asia/Jakarta')::int;
begin
  delete from public.push_log l where l.sent_at < p_now - interval '3 days';

  return query
  with cand as (
    -- Agenda: dari waktu pengingat sampai 5 menit setelah mulai (aturan sama dengan Beranda).
    -- Agenda pribadi hanya untuk pembuatnya.
    select 'event'::text as kind, e.id::text || '@' || e.starts_at::text as ref, wm.user_id as uid,
           ('Agenda: ' || e.title)::text as title,
           ('Mulai ' || to_char(e.starts_at at time zone 'Asia/Jakarta', 'HH24:MI') ||
             case when e.starts_at <= p_now then ' (sekarang)'
                  when m.mins < 60 then ' (' || m.mins || ' menit lagi)'
                  when m.mins < 1440 then ' (' || (m.mins / 60) || ' jam lagi)'
                  else ' (besok)' end)::text as body,
           'calendar'::text as path
    from public.events e
    cross join lateral (select ceil(extract(epoch from e.starts_at - p_now) / 60)::int as mins) m
    join public.workspace_members wm on wm.workspace_id = e.workspace_id and (not e.is_private or wm.user_id = e.created_by)
    where e.reminder_minutes is not null
      and p_now >= e.starts_at - make_interval(mins => e.reminder_minutes)
      and p_now <= e.starts_at + interval '5 minutes'
    union all
    -- Tugas: tenggat hari ini (mulai 08.00 WIB) dan tenggat besok (mulai 17.00 WIB). Tugas bertanggung jawab = penerima.
    select case when t.due_date = v_today then 'task-today' else 'task-eve' end, t.id::text || '@' || t.due_date::text, wm.user_id,
           'Tugas: ' || t.title, case when t.due_date = v_today then 'Tenggat hari ini' else 'Tenggat besok' end, 'tasks'
    from public.tasks t
    join public.workspace_members wm on wm.workspace_id = t.workspace_id and (t.assignee_id is null or wm.user_id = t.assignee_id)
    where t.status <> 'done' and t.due_date is not null
      and ((t.due_date = v_today and v_hour >= 8) or (t.due_date = v_today + 1 and v_hour >= 17))
    union all
    -- Obrolan: pesan pasangan dalam 3 menit terakhir (bukan balasan bot).
    select 'chat', msg.id::text, wm.user_id, coalesce(p.display_name, 'Pesan baru'), left(msg.body, 120), 'chat'
    from public.messages msg
    join public.workspace_members wm on wm.workspace_id = msg.workspace_id and wm.user_id <> msg.sender_id
    left join public.profiles p on p.id = msg.sender_id
    where not msg.is_bot and msg.sender_id is not null
      and msg.created_at > p_now - interval '3 minutes' and msg.created_at <= p_now
  ),
  -- Hanya yang punya perangkat terdaftar; kalau belum, tidak dicatat agar tidak "hangus" sebelum mengaktifkan.
  claimed as (
    insert into public.push_log (kind, ref, user_id)
    select c.kind, c.ref, c.uid from cand c
    where exists (select 1 from public.push_subscriptions s where s.user_id = c.uid)
    on conflict do nothing
    returning kind, ref, user_id
  )
  select s.user_id, s.endpoint, s.p256dh, s.auth_key, c.title, c.body, c.path, (c.kind || ':' || c.ref)::text
  from claimed cl
  join cand c on c.kind = cl.kind and c.ref = cl.ref and c.uid = cl.user_id
  join public.push_subscriptions s on s.user_id = cl.user_id;
end $$;

revoke execute on function public.limit_push_subscriptions() from public, anon, authenticated;
revoke execute on function public.claim_notifications(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_notifications(timestamptz) to service_role;

commit;
