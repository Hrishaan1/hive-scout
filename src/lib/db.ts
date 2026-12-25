// Shared cloud database: Supabase project "Rung" (tables hs_teams, hs_matches, hs_entries, hs_event_syncs).
// The publishable anon key is safe to ship. Team codes are created and looked up through
// security-definer functions, so the anon role cannot list teams directly.
export type Alliance = 'red' | 'blue';

export interface TeamRow {
  id: string;
  name: string;
  ftc_number: number;
  join_code: string;
  created_at: string;
}

export interface MatchRow {
  id: string;
  team_id: string;
  event_name: string;
  match_number: string;
  red_1: number;
  red_2: number;
  blue_1: number;
  blue_2: number;
  created_by: string;
  created_at: string;
}

export interface EntryRow {
  id: string;
  team_id: string;
  match_id: string;
  team_number: number;
  alliance: Alliance;
  scout_name: string;
  auto_leave: boolean;
  auto_park: boolean;
  auto_pollen: number;
  auto_nectar: number;
  auto_hive_tips: number;
  tele_park: boolean;
  tele_pollen: number;
  tele_nectar: number;
  tele_hive_tips: number;
  flowers_filled: number;
  flower_elements: number;
  minor_fouls: number;
  major_fouls: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ScheduleMatch {
  label: string;
  description: string;
  tournament_level: string;
  scheduled_start: string;
  red_1: number;
  red_2: number;
  blue_1: number;
  blue_2: number;
}

export interface ScheduleTeam {
  number: number;
  name: string;
  school: string;
  location: string;
}

export interface EventSyncRow {
  id: string;
  team_id: string;
  season: number;
  event_code: string;
  event_name: string;
  matches: ScheduleMatch[];
  teams: ScheduleTeam[];
  synced_by: string;
  synced_at: string;
}

const SUPABASE_URL = 'https://jkwssgkvflobhfecvbom.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imprd3NzZ2t2ZmxvYmhmZWN2Ym9tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwOTUwODUsImV4cCI6MjExMjY3MTA4NX0.kmqX5YBsAFoylOfS8cFaLvb7MQjPh8uNiJs-mS5a6k4';

async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
    const text = await res.text();
    if (!res.ok) {
      let message = `Database error (${res.status})`;
      try {
        const parsed = JSON.parse(text) as { message?: string };
        if (parsed.message) message = parsed.message;
      } catch {
        /* keep default message */
      }
      throw new Error(message);
    }
    return (text ? JSON.parse(text) : null) as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw new Error('The database took too long to answer');
    if (err instanceof TypeError) throw new Error('Could not reach the database');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- Teams (through security-definer functions) ---------- */

export async function createTeam(name: string, ftcNumber: number): Promise<TeamRow> {
  const row = await rest<TeamRow>('rpc/hs_create_team', {
    method: 'POST',
    body: JSON.stringify({ p_name: name, p_ftc_number: ftcNumber }),
  });
  if (!row || !row.join_code) throw new Error('Could not create the team');
  return row;
}

export async function joinTeamByCode(code: string): Promise<TeamRow | null> {
  const rows = await rest<TeamRow[]>('rpc/hs_join_team', {
    method: 'POST',
    body: JSON.stringify({ p_code: code }),
  });
  return rows && rows.length > 0 ? rows[0] : null;
}

/* ---------- Team-scoped scouting data ---------- */

export async function fetchAll(teamId: string): Promise<{ matches: MatchRow[]; entries: EntryRow[]; events: EventSyncRow[] }> {
  const teamFilter = `team_id=eq.${encodeURIComponent(teamId)}`;
  const [matches, entries, events] = await Promise.all([
    rest<MatchRow[]>(`hs_matches?select=*&${teamFilter}&order=created_at.desc&limit=500`),
    rest<EntryRow[]>(`hs_entries?select=*&${teamFilter}&order=updated_at.desc&limit=2000`),
    rest<EventSyncRow[]>(`hs_event_syncs?select=*&${teamFilter}&order=synced_at.desc&limit=20`),
  ]);
  return { matches: matches ?? [], entries: entries ?? [], events: events ?? [] };
}

export async function upsertMatch(row: MatchRow): Promise<MatchRow> {
  const rows = await rest<MatchRow[]>('hs_matches?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(row),
  });
  return rows[0];
}

export async function upsertEntry(row: EntryRow): Promise<EntryRow> {
  const rows = await rest<EntryRow[]>('hs_entries?on_conflict=match_id,team_number', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(row),
  });
  return rows[0];
}

export async function upsertEventSync(row: Omit<EventSyncRow, 'id'>): Promise<EventSyncRow> {
  const rows = await rest<EventSyncRow[]>('hs_event_syncs?on_conflict=team_id,season,event_code', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(row),
  });
  return rows[0];
}
