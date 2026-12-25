// Shared cloud database: Supabase project "Rung" (tables hs_matches and hs_entries).
// The publishable anon key is safe to ship: row level security only opens these two tables.
export type Alliance = 'red' | 'blue';

export interface MatchRow {
  id: string;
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

export async function fetchAll(): Promise<{ matches: MatchRow[]; entries: EntryRow[] }> {
  const [matches, entries] = await Promise.all([
    rest<MatchRow[]>('hs_matches?select=*&order=created_at.desc&limit=500'),
    rest<EntryRow[]>('hs_entries?select=*&order=updated_at.desc&limit=2000'),
  ]);
  return { matches: matches ?? [], entries: entries ?? [] };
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
