// Event grouping helpers. Every match, scout entry and synced schedule belongs
// to one event. An event key is "code:<FTC event code>" for synced FTC events,
// or "name:<lowercase event name>" for events typed by hand.
import type { EntryRow, EventSyncRow, MatchRow } from './db';

export interface EventInfo {
  key: string;
  code: string;
  name: string;
  season: number | null;
  synced: EventSyncRow | null;
  matchCount: number;
}

const MY_EVENTS_KEY = 'firstpick_my_events_v1';

/** Event keys that this phone added (synced or typed by hand). */
export function readMyEventKeys(): string[] {
  try {
    const raw = localStorage.getItem(MY_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

function writeMyEventKeys(keys: string[]) {
  try {
    localStorage.setItem(MY_EVENTS_KEY, JSON.stringify(keys));
  } catch {
    /* ignore */
  }
}

export function rememberMyEvent(key: string) {
  if (!key) return;
  const keys = readMyEventKeys();
  if (keys.includes(key)) return;
  writeMyEventKeys([...keys, key]);
}

export function forgetMyEvent(key: string) {
  const keys = readMyEventKeys();
  if (!keys.includes(key)) return;
  writeMyEventKeys(keys.filter((k) => k !== key));
}

/**
 * True when this phone can remove the event. Only events this phone added are
 * removable: synced rows it owns (or older rows with no owner yet), and typed
 * events it created or where every match came from this phone.
 */
export function canRemoveEvent(ev: EventInfo, matches: MatchRow[], myId: string, myKeys: string[]): boolean {
  const mine = myKeys.includes(ev.key);
  const validId = Boolean(myId) && myId !== 's-anon';
  if (ev.synced) {
    const owner = ev.synced.owner_id ?? '';
    return mine || owner === '' || (validId && owner === myId);
  }
  if (mine) return true;
  if (!validId) return false;
  const eventMatches = matches.filter((m) => matchEventKey(m) === ev.key);
  return eventMatches.length > 0 && eventMatches.every((m) => (m.created_by_id ?? '') === myId);
}

export function eventKey(code: string, name: string): string {
  const c = code.trim().toUpperCase();
  if (c) return `code:${c}`;
  return `name:${name.trim().toLowerCase()}`;
}

export function matchEventKey(m: Pick<MatchRow, 'event_code' | 'event_name'>): string {
  return eventKey(m.event_code, m.event_name);
}

export function entryEventKey(e: Pick<EntryRow, 'event_code' | 'event_name'>): string {
  return eventKey(e.event_code, e.event_name);
}

export function eventNameOf(ev: { code: string; name: string }): string {
  return ev.name.trim() || ev.code.trim() || 'Unnamed event';
}

/** All events seen in the shared pool: synced FTC events first, then manual ones. */
export function listEvents(syncs: EventSyncRow[], matches: MatchRow[]): EventInfo[] {
  const map = new Map<string, EventInfo>();
  for (const s of syncs) {
    const code = s.event_code.trim().toUpperCase();
    const name = s.event_name.trim() || code;
    const key = eventKey(code, name);
    const prev = map.get(key);
    if (!prev || s.synced_at > (prev.synced?.synced_at ?? '')) {
      map.set(key, {
        key,
        code,
        name,
        season: s.season,
        synced: s,
        matchCount: prev?.matchCount ?? 0,
      });
    }
  }
  for (const m of matches) {
    const key = matchEventKey(m);
    const code = m.event_code.trim().toUpperCase();
    const name = m.event_name.trim();
    const existing = map.get(key);
    if (existing) {
      existing.matchCount += 1;
    } else {
      map.set(key, {
        key,
        code,
        name: name || code || 'Unnamed event',
        season: null,
        synced: null,
        matchCount: 1,
      });
    }
  }
  return [...map.values()].sort((a, b) => {
    if (a.synced && b.synced) return b.synced.synced_at.localeCompare(a.synced.synced_at);
    if (a.synced) return -1;
    if (b.synced) return 1;
    return a.name.localeCompare(b.name);
  });
}
