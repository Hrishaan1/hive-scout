import type { EntryRow, MatchRow } from './db';

export const HOME_TEAM = 28874;

export function teamNickname(team: number): string | null {
  return team === HOME_TEAM ? 'ThermoDynamics' : null;
}

export function matchTitle(m: MatchRow): string {
  const n = m.match_number.trim();
  if (/^\d+$/.test(n)) return `Match ${n}`;
  return n;
}

export function allianceFor(m: MatchRow, team: number): 'red' | 'blue' | null {
  if (team === m.red_1 || team === m.red_2) return 'red';
  if (team === m.blue_1 || team === m.blue_2) return 'blue';
  return null;
}

export function parseTeam(raw: string): number | null {
  const cleaned = raw.trim();
  if (!/^\d{1,5}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return n > 0 ? n : null;
}

export function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const diff = Math.max(0, Date.now() - then);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(then).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function shortTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function fmtPts(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function entryFor(entries: EntryRow[], matchId: string, team: number, scoutId?: string): EntryRow | undefined {
  return entries.find(
    (e) => e.match_id === matchId && e.team_number === team && (scoutId === undefined || e.scout_id === scoutId)
  );
}

/** Short initials for a scout name, e.g. "Anna Reed" -> "AR". */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Who scouted this entry, with the squad label when there is one. */
export function scoutLine(entry: EntryRow): string {
  const name = entry.scout_name.trim() || 'Unnamed scout';
  return entry.squad_name.trim() ? `${name} · ${entry.squad_name.trim()}` : name;
}

/** Font-size class for a team number inside a fixed-size tag. */
export function numClass(team: number): string {
  const len = String(team).length;
  if (len >= 5) return 'num-wide';
  if (len === 4) return 'num-mid';
  return '';
}

/** Normalise a typed join code: uppercase, keep letters and digits. */
export function cleanCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}
