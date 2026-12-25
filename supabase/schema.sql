-- Hive Scout database schema (Supabase / PostgreSQL)
-- The app stores every scouted match and robot in these two tables.
-- Teams have no accounts, so the anon role gets open read/insert/update on these tables only.
-- Run this once in a fresh Supabase project (SQL editor).

create table if not exists public.hs_matches (
  id uuid primary key,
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

alter table public.hs_matches enable row level security;
alter table public.hs_entries enable row level security;

grant select, insert, update on public.hs_matches, public.hs_entries to anon, authenticated;

create policy hs_matches_read on public.hs_matches for select to anon, authenticated using (true);
create policy hs_matches_insert on public.hs_matches for insert to anon, authenticated with check (true);
create policy hs_matches_update on public.hs_matches for update to anon, authenticated using (true) with check (true);

create policy hs_entries_read on public.hs_entries for select to anon, authenticated using (true);
create policy hs_entries_insert on public.hs_entries for insert to anon, authenticated with check (true);
create policy hs_entries_update on public.hs_entries for update to anon, authenticated using (true) with check (true);
