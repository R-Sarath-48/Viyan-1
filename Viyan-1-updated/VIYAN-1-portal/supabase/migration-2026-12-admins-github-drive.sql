-- ═══════════════════════════════════════════════════════════════════════
--  VIYAN-1 portal — update for: two (or more) equal admins, GitHub page, Google Drive copy
--  Run ONCE in Supabase: SQL Editor → New query → paste → Run.  Safe to run again.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. Admins ──────────────────────────────────────────────────────────
-- Every admin already has the same power (all rules check role = 'admin').
-- This adds one safety rule: the last remaining admin can't be demoted, so the team can't lock itself out.
create or replace function public.guard_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and auth.uid() is not null then
    new.role := old.role; new.slot := old.slot; new.email := old.email;
  end if;
  if old.role = 'admin' and new.role <> 'admin'
     and (select count(*) from profiles where role = 'admin' and id <> old.id) = 0 then
    raise exception 'This is the last admin — make someone else admin first';
  end if;
  return new;
end $$;

-- ── 2. GitHub page: the team repo, readable by every signed-in member ──
alter table public.settings add column if not exists github_repo text not null default '';

create or replace function public.team_repo() returns text language sql stable security definer set search_path = public as $$
  select case when auth.uid() is not null then (select github_repo from settings where id = 1) end;
$$;
create or replace function public.set_team_repo(repo text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Only the team lead or coordinator can change the team repo'; end if;
  if repo !~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' and repo <> '' then raise exception 'Repo must look like owner/name'; end if;
  update settings set github_repo = repo where id = 1;
end $$;
grant execute on function public.team_repo() to authenticated;
grant execute on function public.set_team_repo(text) to authenticated;

-- ── 3. Google Drive copy ───────────────────────────────────────────────
-- Which uploads are already in Drive (written only by the drive-sync Edge Function)
create table if not exists public.drive_files (
  storage_path text primary key,
  task_id bigint references public.tasks on delete set null,
  slot text,
  drive_id text not null,
  drive_url text,
  file_name text,
  uploaded_by uuid,
  created_at timestamptz not null default now()
);
alter table public.drive_files enable row level security;
drop policy if exists drive_files_read on public.drive_files;
create policy drive_files_read on public.drive_files for select using (public.is_staff());

-- Folder / sheet ids the function remembers (service role only — no policies on purpose)
create table if not exists public.drive_state (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
alter table public.drive_state enable row level security;
