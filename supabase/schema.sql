-- Team Board schema
-- Run this in the Supabase SQL editor (or via `supabase db push`).
-- Auth update: the policies below replace the earlier permissive anon policies
-- and require Supabase Auth sessions (`auth.role() = 'authenticated'`).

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
alter table public.board enable row level security;

drop policy if exists "anon read board" on public.board;
drop policy if exists "anon write board" on public.board;
drop policy if exists "authenticated read board" on public.board;
drop policy if exists "authenticated insert board" on public.board;
drop policy if exists "authenticated update board" on public.board;
drop policy if exists "authenticated delete board" on public.board;

create policy "authenticated read board"
  on public.board for select
  to authenticated
  using (auth.role() = 'authenticated');

create policy "authenticated insert board"
  on public.board for insert
  to authenticated
  with check (auth.role() = 'authenticated');

create policy "authenticated update board"
  on public.board for update
  to authenticated
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

create policy "authenticated delete board"
  on public.board for delete
  to authenticated
  using (auth.role() = 'authenticated');

-- Storage bucket for uploaded files.
insert into storage.buckets (id, name, public)
values ('team-files', 'team-files', false)
on conflict (id) do update set public = false;

drop policy if exists "anon read team-files" on storage.objects;
drop policy if exists "anon upload team-files" on storage.objects;
drop policy if exists "anon delete team-files" on storage.objects;
drop policy if exists "authenticated read team-files" on storage.objects;
drop policy if exists "authenticated upload team-files" on storage.objects;
drop policy if exists "authenticated update team-files" on storage.objects;
drop policy if exists "authenticated delete team-files" on storage.objects;

create policy "authenticated read team-files"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'team-files' and auth.role() = 'authenticated');

create policy "authenticated upload team-files"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'team-files' and auth.role() = 'authenticated');

create policy "authenticated update team-files"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'team-files' and auth.role() = 'authenticated')
  with check (bucket_id = 'team-files' and auth.role() = 'authenticated');

create policy "authenticated delete team-files"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'team-files' and auth.role() = 'authenticated');
