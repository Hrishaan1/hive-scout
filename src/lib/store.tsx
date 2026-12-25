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
  createTeam,
  fetchAll,
  joinTeamByCode,
  upsertEntry,
  upsertEventSync,
  upsertMatch,
  type EntryRow,
  type EventSyncRow,
  type MatchRow,
  type TeamRow,
} from './db';
import { toast } from './toast';

const TEAM_KEY = 'firstpick_team_v1';

interface Outbox {
  matches: Record<string, { payload: MatchRow; queued_at: number }>;
  entries: Record<string, { payload: EntryRow; queued_at: number }>;
}
interface ServerData {
  matches: MatchRow[];
  entries: EntryRow[];
  events: EventSyncRow[];
}

export const entryKey = (matchId: string, team: number) => `${matchId}:${team}`;

const cacheKey = (teamId: string) => `firstpick_cache_v2_${teamId}`;
const outboxKey = (teamId: string) => `firstpick_outbox_v2_${teamId}`;

function emptyData(): ServerData {
  return { matches: [], entries: [], events: [] };
}
function emptyOutbox(): Outbox {
  return { matches: {}, entries: {} };
}

function readTeam(): TeamRow | null {
  try {
    const raw = localStorage.getItem(TEAM_KEY);
    if (!raw) return null;
    const t = JSON.parse(raw) as Partial<TeamRow>;
    if (!t || typeof t.id !== 'string' || typeof t.join_code !== 'string') return null;
    return {
      id: t.id,
      name: t.name ?? 'Scout team',
      ftc_number: Number(t.ftc_number) || 0,
      join_code: String(t.join_code).toUpperCase(),
      created_at: t.created_at ?? '',
    };
  } catch {
    return null;
  }
}

function storeTeam(team: TeamRow | null) {
  try {
    if (team) localStorage.setItem(TEAM_KEY, JSON.stringify(team));
    else localStorage.removeItem(TEAM_KEY);
  } catch {
    /* ignore */
  }
}

function readOutbox(teamId: string): Outbox {
  try {
    const raw = localStorage.getItem(outboxKey(teamId));
    if (!raw) return emptyOutbox();
    const parsed = JSON.parse(raw) as Partial<Outbox>;
    return { matches: parsed.matches ?? {}, entries: parsed.entries ?? {} };
  } catch {
    return emptyOutbox();
  }
}

function writeOutbox(teamId: string, ob: Outbox) {
  try {
    localStorage.setItem(outboxKey(teamId), JSON.stringify(ob));
  } catch {
    /* storage full or blocked: the in-memory state still holds the data */
  }
}

function countOutbox(ob: Outbox): number {
  return Object.keys(ob.matches).length + Object.keys(ob.entries).length;
}

function readCache(teamId: string): ServerData {
  try {
    const raw = localStorage.getItem(cacheKey(teamId));
    if (!raw) return emptyData();
    const parsed = JSON.parse(raw) as Partial<ServerData>;
    return { matches: parsed.matches ?? [], entries: parsed.entries ?? [], events: parsed.events ?? [] };
  } catch {
    return emptyData();
  }
}

function writeCache(teamId: string, data: ServerData) {
  try {
    localStorage.setItem(cacheKey(teamId), JSON.stringify(data));
  } catch {
    /* ignore quota errors */
  }
}

function merge(server: ServerData, ob: Outbox): ServerData {
  const matchMap = new Map<string, MatchRow>();
  for (const m of server.matches) matchMap.set(m.id, m);
  for (const op of Object.values(ob.matches)) matchMap.set(op.payload.id, op.payload);
  const entryMap = new Map<string, EntryRow>();
  for (const e of server.entries) entryMap.set(entryKey(e.match_id, e.team_number), e);
  for (const op of Object.values(ob.entries)) entryMap.set(entryKey(op.payload.match_id, op.payload.team_number), op.payload);
  return {
    matches: [...matchMap.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    entries: [...entryMap.values()],
    events: [...server.events].sort((a, b) => b.synced_at.localeCompare(a.synced_at)),
  };
}

interface StoreValue {
  ready: boolean;
  team: TeamRow | null;
  matches: MatchRow[];
  entries: EntryRow[];
  events: EventSyncRow[];
  online: boolean;
  syncing: boolean;
  pending: number;
  syncError: string | null;
  refresh: () => Promise<void>;
  syncNow: () => void;
  saveMatch: (m: MatchRow) => void;
  saveEntry: (e: EntryRow) => void;
  saveEventSync: (row: Omit<EventSyncRow, 'id'>) => Promise<EventSyncRow>;
  createNewTeam: (name: string, ftcNumber: number) => Promise<TeamRow>;
  joinExistingTeam: (code: string) => Promise<TeamRow | null>;
  leaveTeam: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

function initialView(team: TeamRow | null): ServerData {
  if (!team) return emptyData();
  return merge(readCache(team.id), readOutbox(team.id));
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const initialTeam = useRef<TeamRow | null>(readTeam()).current;
  const [team, setTeam] = useState<TeamRow | null>(initialTeam);
  const [view, setView] = useState<ServerData>(() => initialView(initialTeam));
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [syncing, setSyncing] = useState(false);
  const [pending, setPending] = useState(() => (initialTeam ? countOutbox(readOutbox(initialTeam.id)) : 0));
  const [syncError, setSyncError] = useState<string | null>(null);

  const teamRef = useRef<TeamRow | null>(initialTeam);
  const serverRef = useRef<ServerData>(initialTeam ? readCache(initialTeam.id) : emptyData());
  const syncingRef = useRef(false);
  const queuedRef = useRef(false);
  const syncRef = useRef<() => Promise<void>>(async () => {});

  const publish = useCallback((server?: ServerData) => {
    const t = teamRef.current;
    if (server) serverRef.current = server;
    if (!t) {
      setView(emptyData());
      setPending(0);
      setReady(true);
      return;
    }
    writeCache(t.id, serverRef.current);
    const ob = readOutbox(t.id);
    setPending(countOutbox(ob));
    setView(merge(serverRef.current, ob));
    setReady(true);
  }, []);

  const refresh = useCallback(async () => {
    const t = teamRef.current;
    if (!t) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOnline(false);
      return;
    }
    try {
      const data = await fetchAll(t.id);
      if (teamRef.current?.id !== t.id) return;
      publish(data);
      setSyncError(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Could not reach the database');
    }
  }, [publish]);

  const runSync = useCallback(async () => {
    const t = teamRef.current;
    if (!t) return;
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
      const first = readOutbox(t.id);
      const matchOps = Object.values(first.matches).sort((a, b) => a.queued_at - b.queued_at);
      for (const op of matchOps) {
        await upsertMatch(op.payload);
        const ob = readOutbox(t.id);
        delete ob.matches[op.payload.id];
        writeOutbox(t.id, ob);
        setPending(countOutbox(ob));
        sentAny = true;
      }
      const ob2 = readOutbox(t.id);
      const entryOps = Object.values(ob2.entries).sort((a, b) => a.queued_at - b.queued_at);
      for (const op of entryOps) {
        await upsertEntry(op.payload);
        const ob = readOutbox(t.id);
        delete ob.entries[entryKey(op.payload.match_id, op.payload.team_number)];
        writeOutbox(t.id, ob);
        setPending(countOutbox(ob));
        sentAny = true;
      }
      const data = await fetchAll(t.id);
      if (teamRef.current?.id === t.id) {
        publish(data);
        setSyncError(null);
      }
      if (sentAny) toast('Synced to your team', 'ok');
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
    if (!teamRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOnline(false);
      return;
    }
    if (countOutbox(readOutbox(teamRef.current.id)) > 0) {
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
      const t = teamRef.current;
      if (!t) return;
      const ob = readOutbox(t.id);
      ob.matches[m.id] = { payload: m, queued_at: Date.now() };
      writeOutbox(t.id, ob);
      enqueueAndSync();
    },
    [enqueueAndSync]
  );

  const saveEntry = useCallback(
    (e: EntryRow) => {
      const t = teamRef.current;
      if (!t) return;
      const ob = readOutbox(t.id);
      ob.entries[entryKey(e.match_id, e.team_number)] = { payload: e, queued_at: Date.now() };
      writeOutbox(t.id, ob);
      enqueueAndSync();
    },
    [enqueueAndSync]
  );

  const saveEventSync = useCallback(
    async (row: Omit<EventSyncRow, 'id'>): Promise<EventSyncRow> => {
      const saved = await upsertEventSync(row);
      // Refresh everything so the new schedule is in the shared team view and on this phone.
      await refresh();
      return saved;
    },
    [refresh]
  );

  const activateTeam = useCallback((t: TeamRow) => {
    storeTeam(t);
    teamRef.current = t;
    serverRef.current = readCache(t.id);
    syncingRef.current = false;
    queuedRef.current = false;
    setSyncing(false);
    setSyncError(null);
    setTeam(t);
    setReady(true);
    publish();
    window.setTimeout(() => {
      void syncRef.current();
    }, 30);
  }, [publish]);

  const createNewTeam = useCallback(
    async (name: string, ftcNumber: number): Promise<TeamRow> => {
      const row = await createTeam(name.trim(), ftcNumber);
      activateTeam(row);
      return row;
    },
    [activateTeam]
  );

  const joinExistingTeam = useCallback(
    async (code: string): Promise<TeamRow | null> => {
      const row = await joinTeamByCode(code);
      if (!row) return null;
      activateTeam(row);
      return row;
    },
    [activateTeam]
  );

  const leaveTeam = useCallback(() => {
    storeTeam(null);
    teamRef.current = null;
    serverRef.current = emptyData();
    setTeam(null);
    setView(emptyData());
    setPending(0);
    setSyncError(null);
    setReady(true);
  }, []);

  useEffect(() => {
    if (teamRef.current) {
      publish();
      syncNow();
    } else {
      setReady(true);
    }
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
      team,
      matches: view.matches,
      entries: view.entries,
      events: view.events,
      online,
      syncing,
      pending,
      syncError,
      refresh,
      syncNow,
      saveMatch,
      saveEntry,
      saveEventSync,
      createNewTeam,
      joinExistingTeam,
      leaveTeam,
    }),
    [
      ready,
      team,
      view,
      online,
      syncing,
      pending,
      syncError,
      refresh,
      syncNow,
      saveMatch,
      saveEntry,
      saveEventSync,
      createNewTeam,
      joinExistingTeam,
      leaveTeam,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
