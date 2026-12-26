import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createSquad,
  deleteEventSync,
  deleteMatchesById,
  fetchAll,
  joinSquadByCode,
  upsertEntry,
  upsertEventSync,
  upsertMatch,
  type EntryRow,
  type EventSyncRow,
  type MatchRow,
  type SquadRow,
} from './db';
import {
  canRemoveEvent,
  eventKey,
  forgetMyEvent,
  listEvents,
  matchEventKey,
  readMyEventKeys,
  rememberMyEvent,
  type EventInfo,
} from './events';
import { getScoutId } from './settings';
import { toast } from './toast';

const SQUAD_KEY = 'firstpick_squad_v1';
const CURRENT_EVENT_KEY = 'firstpick_event_v3';

interface PendingOp<T> {
  payload: T;
  queued_at: number;
}
interface Outbox {
  matches: Record<string, PendingOp<MatchRow>>;
  entries: Record<string, PendingOp<EntryRow>>;
}
interface ServerData {
  matches: MatchRow[];
  entries: EntryRow[];
  events: EventSyncRow[];
}

export const entryKey = (matchId: string, team: number, scoutId: string) => `${matchId}:${team}:${scoutId}`;

const CACHE_KEY = 'firstpick_cache_v3';
const OUTBOX_KEY = 'firstpick_outbox_v3';

function emptyData(): ServerData {
  return { matches: [], entries: [], events: [] };
}
function emptyOutbox(): Outbox {
  return { matches: {}, entries: {} };
}

function readSquad(): SquadRow | null {
  try {
    const raw = localStorage.getItem(SQUAD_KEY);
    if (!raw) return null;
    const t = JSON.parse(raw) as Partial<SquadRow>;
    if (!t || typeof t.id !== 'string' || typeof t.join_code !== 'string') return null;
    return {
      id: t.id,
      name: t.name ?? 'Squad',
      ftc_number: Number(t.ftc_number) || 0,
      join_code: String(t.join_code).toUpperCase(),
      created_at: t.created_at ?? '',
    };
  } catch {
    return null;
  }
}

function storeSquad(squad: SquadRow | null) {
  try {
    if (squad) localStorage.setItem(SQUAD_KEY, JSON.stringify(squad));
    else localStorage.removeItem(SQUAD_KEY);
  } catch {
    /* ignore */
  }
}

function readCurrentEvent(): string {
  try {
    return localStorage.getItem(CURRENT_EVENT_KEY) ?? '';
  } catch {
    return '';
  }
}

function storeCurrentEvent(key: string) {
  try {
    if (key) localStorage.setItem(CURRENT_EVENT_KEY, key);
    else localStorage.removeItem(CURRENT_EVENT_KEY);
  } catch {
    /* ignore */
  }
}

function readOutbox(): Outbox {
  try {
    const raw = localStorage.getItem(OUTBOX_KEY);
    if (!raw) return emptyOutbox();
    const parsed = JSON.parse(raw) as Partial<Outbox>;
    return { matches: parsed.matches ?? {}, entries: parsed.entries ?? {} };
  } catch {
    return emptyOutbox();
  }
}

function writeOutbox(ob: Outbox) {
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(ob));
  } catch {
    /* storage full or blocked: the in-memory state still holds the data */
  }
}

function countOutbox(ob: Outbox): number {
  return Object.keys(ob.matches).length + Object.keys(ob.entries).length;
}

function readCache(): ServerData {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return emptyData();
    const parsed = JSON.parse(raw) as Partial<ServerData>;
    return { matches: parsed.matches ?? [], entries: parsed.entries ?? [], events: parsed.events ?? [] };
  } catch {
    return emptyData();
  }
}

function writeCache(data: ServerData) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    /* ignore quota errors */
  }
}

function merge(server: ServerData, ob: Outbox): ServerData {
  const matchMap = new Map<string, MatchRow>();
  for (const m of server.matches) matchMap.set(m.id, m);
  for (const op of Object.values(ob.matches)) matchMap.set(op.payload.id, op.payload);
  const entryMap = new Map<string, EntryRow>();
  for (const e of server.entries) entryMap.set(entryKey(e.match_id, e.team_number, e.scout_id), e);
  for (const op of Object.values(ob.entries)) entryMap.set(entryKey(op.payload.match_id, op.payload.team_number, op.payload.scout_id), op.payload);
  return {
    matches: [...matchMap.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    entries: [...entryMap.values()],
    events: [...server.events].sort((a, b) => b.synced_at.localeCompare(a.synced_at)),
  };
}

interface StoreValue {
  ready: boolean;
  squad: SquadRow | null;
  matches: MatchRow[];
  entries: EntryRow[];
  events: EventSyncRow[];
  online: boolean;
  syncing: boolean;
  pending: number;
  syncError: string | null;
  currentEventKey: string;
  setCurrentEventKey: (key: string) => void;
  refresh: () => Promise<void>;
  syncNow: () => void;
  saveMatch: (m: MatchRow) => void;
  saveEntry: (e: EntryRow) => void;
  saveEventSync: (row: Omit<EventSyncRow, 'id'>) => Promise<EventSyncRow>;
  /** Removes an event this phone added from local state and the shared pool. Returns true when the event is fully gone. */
  removeEvent: (ev: EventInfo) => Promise<boolean>;
  createNewSquad: (name: string, ftcNumber: string) => Promise<SquadRow>;
  joinExistingSquad: (code: string) => Promise<SquadRow | null>;
  leaveSquad: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

function initialView(): ServerData {
  return merge(readCache(), readOutbox());
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const initialSquad = useRef<SquadRow | null>(readSquad()).current;
  const [squad, setSquad] = useState<SquadRow | null>(initialSquad);
  const [view, setView] = useState<ServerData>(() => initialView());
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [syncing, setSyncing] = useState(false);
  const [pending, setPending] = useState(() => countOutbox(readOutbox()));
  const [syncError, setSyncError] = useState<string | null>(null);
  const [currentEventKey, setCurrentEventKeyState] = useState(() => readCurrentEvent());

  const serverRef = useRef<ServerData>(readCache());
  const syncingRef = useRef(false);
  const queuedRef = useRef(false);
  const syncRef = useRef<() => Promise<void>>(async () => {});

  const publish = useCallback((server?: ServerData) => {
    if (server) serverRef.current = server;
    writeCache(serverRef.current);
    const ob = readOutbox();
    setPending(countOutbox(ob));
    setView(merge(serverRef.current, ob));
    setReady(true);
  }, []);

  const refresh = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOnline(false);
      return;
    }
    try {
      const data = await fetchAll();
      publish(data);
      setSyncError(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Could not reach the database');
    }
  }, [publish]);

  const runSync = useCallback(async () => {
    if (syncingRef.current) {
      queuedRef.current = true;
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOnline(false);
      return;
    }
    syncingRef.current = true;
    setSyncing(true);
    let sentAny = false;
    try {
      // Matches first so entries always have a parent row (foreign key).
      const first = readOutbox();
      const matchOps = Object.values(first.matches).sort((a, b) => a.queued_at - b.queued_at);
      for (const op of matchOps) {
        await upsertMatch(op.payload);
        const ob = readOutbox();
        delete ob.matches[op.payload.id];
        writeOutbox(ob);
        setPending(countOutbox(ob));
        sentAny = true;
      }
      const ob2 = readOutbox();
      const entryOps = Object.values(ob2.entries).sort((a, b) => a.queued_at - b.queued_at);
      for (const op of entryOps) {
        await upsertEntry(op.payload);
        const ob = readOutbox();
        delete ob.entries[entryKey(op.payload.match_id, op.payload.team_number, op.payload.scout_id)];
        writeOutbox(ob);
        setPending(countOutbox(ob));
        sentAny = true;
      }
      const data = await fetchAll();
      publish(data);
      setSyncError(null);
      if (sentAny) toast('Synced to the event board', 'ok');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync failed');
      if (typeof navigator !== 'undefined') setOnline(navigator.onLine);
      if (sentAny) toast('Some scouts are saved on this phone and still waiting to sync', 'warn');
    } finally {
      syncingRef.current = false;
      setSyncing(false);
      if (queuedRef.current) {
        queuedRef.current = false;
        window.setTimeout(() => {
          void syncRef.current();
        }, 60);
      }
    }
  }, [publish]);

  syncRef.current = runSync;

  const syncNow = useCallback(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOnline(false);
      return;
    }
    if (countOutbox(readOutbox()) > 0) {
      void syncRef.current();
    } else {
      void refresh();
    }
  }, [refresh]);

  const enqueueAndSync = useCallback(() => {
    publish();
    void syncRef.current();
  }, [publish]);

  const saveMatch = useCallback(
    (m: MatchRow) => {
      const ob = readOutbox();
      ob.matches[m.id] = { payload: m, queued_at: Date.now() };
      writeOutbox(ob);
      enqueueAndSync();
    },
    [enqueueAndSync]
  );

  const saveEntry = useCallback(
    (e: EntryRow) => {
      const ob = readOutbox();
      ob.entries[entryKey(e.match_id, e.team_number, e.scout_id)] = { payload: e, queued_at: Date.now() };
      writeOutbox(ob);
      enqueueAndSync();
    },
    [enqueueAndSync]
  );

  const saveEventSync = useCallback(
    async (row: Omit<EventSyncRow, 'id'>): Promise<EventSyncRow> => {
      const saved = await upsertEventSync(row);
      rememberMyEvent(eventKey(saved.event_code, saved.event_name));
      // Refresh so the new schedule is in the shared view and cached on this phone.
      await refresh();
      return saved;
    },
    [refresh]
  );

  const setCurrentEventKey = useCallback((key: string) => {
    storeCurrentEvent(key);
    setCurrentEventKeyState(key);
  }, []);

  const removeEvent = useCallback(
    async (ev: EventInfo): Promise<boolean> => {
      const myId = getScoutId();
      const myKeys = readMyEventKeys();
      if (!canRemoveEvent(ev, serverRef.current.matches, myId, myKeys)) {
        throw new Error('You can only remove an event that this phone added.');
      }
      const ob = readOutbox();
      const pendingMatches = Object.values(ob.matches).filter((op) => matchEventKey(op.payload) === ev.key);
      const pendingMatchIds = new Set(pendingMatches.map((op) => op.payload.id));
      const ownServerMatches = serverRef.current.matches.filter(
        (m) => matchEventKey(m) === ev.key && Boolean(myId) && myId !== 's-anon' && (m.created_by_id ?? '') === myId
      );
      const serverMatchIds = ownServerMatches.map((m) => m.id);
      const deletedMatchIds = new Set<string>([...serverMatchIds, ...pendingMatchIds]);

      // Delete from the shared pool first. Only rows this phone added are removed.
      if (ev.synced) await deleteEventSync(ev.synced.id);
      if (serverMatchIds.length > 0) await deleteMatchesById(serverMatchIds);

      // Drop pending offline rows for this event so they do not upload it again.
      for (const op of pendingMatches) delete ob.matches[op.payload.id];
      for (const [k, op] of Object.entries(ob.entries)) {
        if (deletedMatchIds.has(op.payload.match_id)) delete ob.entries[k];
      }
      writeOutbox(ob);

      forgetMyEvent(ev.key);
      const next: ServerData = {
        matches: serverRef.current.matches.filter((m) => !deletedMatchIds.has(m.id)),
        entries: serverRef.current.entries.filter((e) => !deletedMatchIds.has(e.match_id)),
        events: serverRef.current.events.filter((s) => !(ev.synced && s.id === ev.synced.id)),
      };
      publish(next);
      const remaining = listEvents(next.events, next.matches);
      if (currentEventKey === ev.key) setCurrentEventKey(remaining[0]?.key ?? '');
      // Best effort: pick up anything other scouts changed meanwhile.
      await refresh();
      return !remaining.some((e) => e.key === ev.key);
    },
    [currentEventKey, publish, refresh, setCurrentEventKey]
  );

  const activateSquad = useCallback((s: SquadRow) => {
    storeSquad(s);
    setSquad(s);
  }, []);

  const createNewSquad = useCallback(
    async (name: string, ftcNumber: string): Promise<SquadRow> => {
      const row = await createSquad(name.trim(), ftcNumber.trim());
      activateSquad(row);
      return row;
    },
    [activateSquad]
  );

  const joinExistingSquad = useCallback(
    async (code: string): Promise<SquadRow | null> => {
      const row = await joinSquadByCode(code);
      if (!row) return null;
      activateSquad(row);
      return row;
    },
    [activateSquad]
  );

  const leaveSquad = useCallback(() => {
    storeSquad(null);
    setSquad(null);
  }, []);

  useEffect(() => {
    publish();
    syncNow();
    const onOnline = () => {
      setOnline(true);
      syncNow();
    };
    const onOffline = () => setOnline(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) syncNow();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === 'visible') syncNow();
    }, 12000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [publish, syncNow]);

  const value = useMemo<StoreValue>(
    () => ({
      ready,
      squad,
      matches: view.matches,
      entries: view.entries,
      events: view.events,
      online,
      syncing,
      pending,
      syncError,
      currentEventKey,
      setCurrentEventKey,
      refresh,
      syncNow,
      saveMatch,
      saveEntry,
      saveEventSync,
      removeEvent,
      createNewSquad,
      joinExistingSquad,
      leaveSquad,
    }),
    [
      ready,
      squad,
      view,
      online,
      syncing,
      pending,
      syncError,
      currentEventKey,
      setCurrentEventKey,
      refresh,
      syncNow,
      saveMatch,
      saveEntry,
      saveEventSync,
      removeEvent,
      createNewSquad,
      joinExistingSquad,
      leaveSquad,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
