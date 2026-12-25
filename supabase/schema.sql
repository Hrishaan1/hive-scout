-- FirstPick database schema (Supabase / PostgreSQL)
-- Zero-login FTC scouting: teams are joined with a 6-character code, and every
-- match, scout and synced event is scoped to one team.
-- Run this once in a fresh Supabase project (SQL editor). Safe to re-run.

-- ------------------------------------------------------------
-- 1. Teams (no direct access for anon; only the RPCs below)
-- ------------------------------------------------------------
create table if not exists public.hs_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  ftc_number text not null default '',
  join_code text not null unique,
  created_at timestamptz not null default now()
);

alter table public.hs_teams enable row level security;
revoke all on public.hs_teams from anon, authenticated;

-- Create a team and return its join code. The code is 6 characters from an
-- alphabet without look-alike characters (no 0/O/1/I/L).
create or replace function public.hs_create_team(p_name text, p_ftc_number text default '')
returns public.hs_teams
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
  v_team public.hs_teams;
  v_try int := 0;
begin
  p_name := left(trim(coalesce(p_name, '')), 40);
  p_ftc_number := left(trim(coalesce(p_ftc_number, '')), 10);
  if length(p_name) = 0 then
    raise exception 'Team name is required';
  end if;

  loop
    v_try := v_try + 1;
    select string_agg(substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1), '')
      into v_code
      from generate_series(1, 6);
    begin
      insert into public.hs_teams (name, ftc_number, join_code)
      values (p_name, p_ftc_number, v_code)
      returning * into v_team;
      return v_team;
    exception when unique_violation then
      if v_try > 25 then
        raise exception 'Could not generate a join code, try again';
      end if;
    end;
  end loop;
end;
$$;

-- Look up a team by join code (case-insensitive).
create or replace function public.hs_join_team(p_code text)
returns public.hs_teams
language sql
stable
security definer
set search_path = public
as $$
  select * from public.hs_teams
  where join_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
  limit 1;
$$;

revoke all on function public.hs_create_team(text, text) from public;
revoke all on function public.hs_join_team(text) from public;
grant execute on function public.hs_create_team(text, text) to anon, authenticated;
grant execute on function public.hs_join_team(text) to anon, authenticated;

-- ------------------------------------------------------------
-- 2. Matches and scouts, each scoped to a team
-- ------------------------------------------------------------
create table if not exists public.hs_matches (
  id uuid primary key,
  team_id uuid references public.hs_teams (id) on delete cascade,
  event_name text not null default '',
  match_number text not null,
  red_1 int not null,
  red_2 int not null,
  blue_1 int not null,
  blue_2 int not null,
  created_by text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.hs_entries (
  id uuid primary key,
  team_id uuid references public.hs_teams (id) on delete cascade,
  match_id uuid not null references public.hs_matches (id) on delete cascade,
  team_number int not null,
  alliance text not null check (alliance in ('red', 'blue')),
  scout_name text not null default '',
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
  unique (match_id, team_number)
);

-- For projects created before team sync: add the team columns in place.
alter table public.hs_matches add column if not exists team_id uuid references public.hs_teams (id) on delete cascade;
alter table public.hs_entries add column if not exists team_id uuid references public.hs_teams (id) on delete cascade;

create index if not exists hs_matches_team_idx on public.hs_matches (team_id);
create index if not exists hs_entries_team_idx on public.hs_entries (team_id);
create index if not exists hs_entries_match_idx on public.hs_entries (match_id);

alter table public.hs_matches enable row level security;
alter table public.hs_entries enable row level security;

grant select, insert, update, delete on public.hs_matches, public.hs_entries to anon, authenticated;

drop policy if exists hs_matches_read on public.hs_matches;
drop policy if exists hs_matches_insert on public.hs_matches;
drop policy if exists hs_matches_update on public.hs_matches;
drop policy if exists hs_matches_delete on public.hs_matches;
drop policy if exists hs_entries_read on public.hs_entries;
drop policy if exists hs_entries_insert on public.hs_entries;
drop policy if exists hs_entries_update on public.hs_entries;
drop policy if exists hs_entries_delete on public.hs_entries;

create policy hs_matches_read on public.hs_matches for select to anon, authenticated using (true);
create policy hs_matches_insert on public.hs_matches for insert to anon, authenticated with check (true);
create policy hs_matches_update on public.hs_matches for update to anon, authenticated using (true) with check (true);
create policy hs_matches_delete on public.hs_matches for delete to anon, authenticated using (true);

create policy hs_entries_read on public.hs_entries for select to anon, authenticated using (true);
create policy hs_entries_insert on public.hs_entries for insert to anon, authenticated with check (true);
create policy hs_entries_update on public.hs_entries for update to anon, authenticated using (true) with check (true);
create policy hs_entries_delete on public.hs_entries for delete to anon, authenticated using (true);

-- ------------------------------------------------------------
-- 3. Synced FTC event schedules, shared with every teammate
--    (one row per team + season + event code)
-- ------------------------------------------------------------
create table if not exists public.hs_event_syncs (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.hs_teams (id) on delete cascade,
  season int not null,
  event_code text not null,
  event_name text not null default '',
  matches jsonb not null default '[]'::jsonb,
  teams jsonb not null default '[]'::jsonb,
  synced_by text not null default '',
  synced_at timestamptz not null default now(),
  unique (team_id, season, event_code)
);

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
