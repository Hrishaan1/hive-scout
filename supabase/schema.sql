-- FirstPick database schema (Supabase / PostgreSQL)
-- Shared event pool: every squad on every phone reads and writes the same
-- event board. Squads are only labels that gather teammates; they never
-- filter or hide data. No login: the anon (publishable) key can read and
-- write the scouting tables, with no team filter.
--
-- NOTE: this script RESETS the scouting tables (drops and recreates them).
-- Run it once in the Supabase SQL editor. It is safe to run again on a fresh
-- dataset.

-- ------------------------------------------------------------
-- 0. Remove the old team-scoped schema (team_id columns, per-team syncs)
-- ------------------------------------------------------------
drop function if exists public.hs_create_team(text, text);
drop function if exists public.hs_create_team(text, integer);
drop function if exists public.hs_join_team(text);
drop function if exists public.hs_create_squad(text, text);
drop function if exists public.hs_join_squad(text);
drop table if exists public.hs_entries cascade;
drop table if exists public.hs_matches cascade;
drop table if exists public.hs_event_syncs cascade;
drop table if exists public.hs_teams cascade;
drop table if exists public.hs_squads cascade;

-- ------------------------------------------------------------
-- 1. Squads (label only; no direct access for anon, only the RPCs below)
-- ------------------------------------------------------------
create table public.hs_squads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  ftc_number text not null default '',
  join_code text not null unique,
  created_at timestamptz not null default now()
);

alter table public.hs_squads enable row level security;
revoke all on public.hs_squads from anon, authenticated;

-- Create a squad and return its join code. The code is 6 characters from an
-- alphabet without look-alike characters (no 0/O/1/I/L).
create or replace function public.hs_create_squad(p_name text, p_ftc_number text default '')
returns public.hs_squads
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
  v_squad public.hs_squads;
  v_try int := 0;
begin
  p_name := left(trim(coalesce(p_name, '')), 40);
  p_ftc_number := left(trim(coalesce(p_ftc_number, '')), 10);
  if length(p_name) = 0 then
    raise exception 'Squad name is required';
  end if;

  loop
    v_try := v_try + 1;
    select string_agg(substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1), '')
      into v_code
      from generate_series(1, 6);
    begin
      insert into public.hs_squads (name, ftc_number, join_code)
      values (p_name, p_ftc_number, v_code)
      returning * into v_squad;
      return v_squad;
    exception when unique_violation then
      if v_try > 25 then
        raise exception 'Could not generate a join code, try again';
      end if;
    end;
  end loop;
end;
$$;

-- Look up a squad by join code (case-insensitive).
create or replace function public.hs_join_squad(p_code text)
returns public.hs_squads
language sql
stable
security definer
set search_path = public
as $$
  select * from public.hs_squads
  where join_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
  limit 1;
$$;

revoke all on function public.hs_create_squad(text, text) from public;
revoke all on function public.hs_join_squad(text) from public;
grant execute on function public.hs_create_squad(text, text) to anon, authenticated;
grant execute on function public.hs_join_squad(text) to anon, authenticated;

-- ------------------------------------------------------------
-- 2. Matches: one shared table for every event
-- ------------------------------------------------------------
create table public.hs_matches (
  id uuid primary key,
  event_code text not null default '',
  event_name text not null default '',
  match_number text not null,
  red_1 int not null,
  red_2 int not null,
  blue_1 int not null,
  blue_2 int not null,
  created_by text not null default '',
  created_by_id text not null default '',
  created_at timestamptz not null default now()
);

create index hs_matches_event_code_idx on public.hs_matches (event_code);
create index hs_matches_created_idx on public.hs_matches (created_at desc);

alter table public.hs_matches enable row level security;
grant select, insert, update, delete on public.hs_matches to anon, authenticated;

drop policy if exists hs_matches_read on public.hs_matches;
drop policy if exists hs_matches_insert on public.hs_matches;
drop policy if exists hs_matches_update on public.hs_matches;
drop policy if exists hs_matches_delete on public.hs_matches;

create policy hs_matches_read on public.hs_matches for select to anon, authenticated using (true);
create policy hs_matches_insert on public.hs_matches for insert to anon, authenticated with check (true);
create policy hs_matches_update on public.hs_matches for update to anon, authenticated using (true) with check (true);
create policy hs_matches_delete on public.hs_matches for delete to anon, authenticated using (true);

-- ------------------------------------------------------------
-- 3. Scout entries: every entry belongs to an event and carries its
--    scout name, device id and squad label. Each scout (device) keeps
--    one entry per robot per match, so many scouts can rate the same robot.
-- ------------------------------------------------------------
create table public.hs_entries (
  id uuid primary key,
  match_id uuid not null references public.hs_matches (id) on delete cascade,
  event_code text not null default '',
  event_name text not null default '',
  team_number int not null,
  alliance text not null check (alliance in ('red', 'blue')),
  scout_id text not null default '',
  scout_name text not null default '',
  squad_id uuid references public.hs_squads (id) on delete set null,
  squad_name text not null default '',
  auto_leave boolean not null default false,
  auto_park boolean not null default false,
  auto_pollen int not null default 0,
  auto_nectar int not null default 0,
  auto_hive_tips int not null default 0,
  tele_park boolean not null default false,
  tele_pollen int not null default 0,
  tele_nectar int not null default 0,
  tele_hive_tips int not null default 0,
  flowers_filled int not null default 0,
  flower_elements int not null default 0,
  minor_fouls int not null default 0,
  major_fouls int not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (match_id, team_number, scout_id)
);

create index hs_entries_event_code_idx on public.hs_entries (event_code);
create index hs_entries_match_idx on public.hs_entries (match_id);
create index hs_entries_updated_idx on public.hs_entries (updated_at desc);

alter table public.hs_entries enable row level security;
grant select, insert, update, delete on public.hs_entries to anon, authenticated;

drop policy if exists hs_entries_read on public.hs_entries;
drop policy if exists hs_entries_insert on public.hs_entries;
drop policy if exists hs_entries_update on public.hs_entries;
drop policy if exists hs_entries_delete on public.hs_entries;

create policy hs_entries_read on public.hs_entries for select to anon, authenticated using (true);
create policy hs_entries_insert on public.hs_entries for insert to anon, authenticated with check (true);
create policy hs_entries_update on public.hs_entries for update to anon, authenticated using (true) with check (true);
create policy hs_entries_delete on public.hs_entries for delete to anon, authenticated using (true);

-- ------------------------------------------------------------
-- 4. Synced FTC event schedules: one shared row per season + event code
-- ------------------------------------------------------------
create table public.hs_event_syncs (
  id uuid primary key default gen_random_uuid(),
  season int not null,
  event_code text not null,
  event_name text not null default '',
  matches jsonb not null default '[]'::jsonb,
  teams jsonb not null default '[]'::jsonb,
  synced_by text not null default '',
  owner_id text not null default '',
  synced_at timestamptz not null default now(),
  unique (season, event_code)
);
-- Additive migration for databases created before owner tracking:
-- alter table public.hs_event_syncs add column if not exists owner_id text not null default '';
-- alter table public.hs_matches add column if not exists created_by_id text not null default '';

alter table public.hs_event_syncs enable row level security;
grant select, insert, update, delete on public.hs_event_syncs to anon, authenticated;

drop policy if exists hs_event_syncs_read on public.hs_event_syncs;
drop policy if exists hs_event_syncs_insert on public.hs_event_syncs;
drop policy if exists hs_event_syncs_update on public.hs_event_syncs;
drop policy if exists hs_event_syncs_delete on public.hs_event_syncs;

create policy hs_event_syncs_read on public.hs_event_syncs for select to anon, authenticated using (true);
create policy hs_event_syncs_insert on public.hs_event_syncs for insert to anon, authenticated with check (true);
create policy hs_event_syncs_update on public.hs_event_syncs for update to anon, authenticated using (true) with check (true);
create policy hs_event_syncs_delete on public.hs_event_syncs for delete to anon, authenticated using (true);
