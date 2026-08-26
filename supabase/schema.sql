-- Team Board schema
-- Run this in the Supabase SQL editor (or via `supabase db push`).

create table if not exists public.board (
  id int primary key,
  data jsonb not null default '{"weeks":[],"cards":[],"files":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.board (id, data)
values (1, '{"weeks":[],"cards":[],"files":[]}'::jsonb)
on conflict (id) do nothing;

-- Realtime: broadcast row changes so all clients stay in sync.
alter publication supabase_realtime add table public.board;

-- Row Level Security.
-- Permissive anon read/write: access to this app is gated in front by
-- Cloudflare Access (email allowlist), so a wide-open policy here is
-- acceptable for this internal 3-person tool. Do not reuse this policy
-- for anything exposed directly to the public internet.
alter table public.board enable row level security;

create policy "anon read board"
  on public.board for select
  to anon
  using (true);

create policy "anon write board"
  on public.board for update
  to anon
  using (true)
  with check (true);

-- Storage bucket for uploaded files.
insert into storage.buckets (id, name, public)
values ('team-files', 'team-files', true)
on conflict (id) do nothing;

create policy "anon read team-files"
  on storage.objects for select
  to anon
  using (bucket_id = 'team-files');

create policy "anon upload team-files"
  on storage.objects for insert
  to anon
  with check (bucket_id = 'team-files');

create policy "anon delete team-files"
  on storage.objects for delete
  to anon
  using (bucket_id = 'team-files');
