-- ═══════════════════════════════════════════════════════════════════════
--  VIYAN-1 portal — update for: more than 7 members, delete recent activity
--  Run ONCE in Supabase: SQL Editor → New query → paste → Run.  Safe to run again.
--  Doesn't change or delete any existing tasks, members or activity.
-- ═══════════════════════════════════════════════════════════════════════

-- ── More than 7 members ────────────────────────────────────────────────
-- Admins can add extra slots from the Team tab, and remove empty ones.
drop policy if exists slots_insert on public.team_slots;
create policy slots_insert on public.team_slots for insert to authenticated with check (public.is_admin());
drop policy if exists slots_delete on public.team_slots;
create policy slots_delete on public.team_slots for delete to authenticated using (public.is_admin());

-- ── Delete recent activity ─────────────────────────────────────────────
drop policy if exists upd_delete on public.task_updates;
create policy upd_delete on public.task_updates for delete to authenticated using (public.is_admin());

-- Remembers each slot's last update when entries are deleted, so members aren't
-- wrongly flagged (and emailed) as inactive after the activity list is cleared.
create table if not exists public.slot_last_activity (
  slot text primary key references public.team_slots(slot) on delete cascade,
  last_update timestamptz not null
);
alter table public.slot_last_activity enable row level security; -- no policies on purpose

create or replace function public.keep_last_activity() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into slot_last_activity (slot, last_update)
  select old.slot, old.created_at where exists (select 1 from team_slots s where s.slot = old.slot)
  on conflict (slot) do update set last_update = greatest(slot_last_activity.last_update, excluded.last_update);
  return old;
end $$;
drop trigger if exists keep_last_activity on public.task_updates;
create trigger keep_last_activity after delete on public.task_updates for each row execute function public.keep_last_activity();

create or replace function public.slot_activity_all() returns table (slot text, last_update timestamptz) language sql stable security definer set search_path = public as $$
  select a.slot, max(a.at) from (
    select u.slot, u.created_at as at from task_updates u
    union all select l.slot, l.last_update from slot_last_activity l) a group by a.slot;
$$;
revoke execute on function public.slot_activity_all() from public, anon, authenticated;
create or replace function public.slot_activity() returns table (slot text, last_update timestamptz) language sql stable security definer set search_path = public as $$
  select a.slot, a.last_update from slot_activity_all() a where public.is_staff();
$$;
