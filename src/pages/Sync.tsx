import { useMemo, useState, type FormEvent } from 'react';
import '../styles-sync.css';
import { Icon } from '../components/Icon';
import { Link, goBack, navigate } from '../lib/router';
import { fetchEvents, isEventOnDate, localToday, syncFtcEvent, type FtcEventInfo } from '../lib/ftc';
import { canRemoveEvent, eventKey, eventNameOf, listEvents, readMyEventKeys, type EventInfo } from '../lib/events';
import { relativeTime, shortTime } from '../lib/format';
import { getScoutId, readScoutName } from '../lib/settings';
import { useStore } from '../lib/store';
import { toast } from '../lib/toast';

const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 4);

export default function SyncPage() {
  const { events, matches, online, saveEventSync, removeEvent, setCurrentEventKey, currentEventKey } = useStore();
  const myId = useMemo(() => getScoutId(), []);
  const [removeBusy, setRemoveBusy] = useState('');
  const [season, setSeason] = useState('2026');
  const [eventCode, setEventCode] = useState('');
  const [eventList, setEventList] = useState<FtcEventInfo[] | null>(null);
  const [todayOnly, setTodayOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [listBusy, setListBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const seasonNum = Number(season);
  const seasonOk = Number.isInteger(seasonNum) && seasonNum >= 2020 && seasonNum <= 2100;

  const syncedEvents = useMemo(() => listEvents(events, matches).filter((e) => e.synced), [events, matches]);

  const today = useMemo(() => localToday(), []);
  const todayEvents = useMemo(() => (eventList ?? []).filter((ev) => isEventOnDate(ev, today)), [eventList, today]);

  const shownEvents = useMemo(() => {
    const base = todayOnly ? todayEvents : eventList ?? [];
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return base;
    return base.filter((ev) => {
      const hay = `${ev.code} ${ev.name} ${ev.place}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [eventList, todayOnly, todayEvents, query]);

  /** Loads the season's event list. Returns true when the list loaded. */
  const loadEvents = async (): Promise<boolean> => {
    setError('');
    setSuccess('');
    if (!seasonOk) {
      setError('Enter a valid season year, for example 2026.');
      return false;
    }
    if (!online) {
      setError('You are offline. Connect to the internet to load events from the FTC API. Synced events still work offline.');
      return false;
    }
    setListBusy(true);
    try {
      const list = await fetchEvents(seasonNum);
      setEventList(list);
      if (list.length === 0) setError(`The FTC API returned no events for the ${seasonNum} season yet.`);
      else toast(`${list.length} events loaded for ${seasonNum}`, 'info');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load events from the FTC API.');
      return false;
    } finally {
      setListBusy(false);
    }
  };

  const toggleToday = async () => {
    setError('');
    setSuccess('');
    if (todayOnly) {
      setTodayOnly(false);
      return;
    }
    if (!eventList) {
      const ok = await loadEvents();
      if (!ok) return;
    }
    setTodayOnly(true);
  };

  const runSync = async (e?: FormEvent) => {
    e?.preventDefault();
    if (syncBusy) return;
    setError('');
    setSuccess('');
    if (!seasonOk) {
      setError('Enter a valid season year, for example 2026.');
      return;
    }
    const code = eventCode.trim().toUpperCase();
    if (!code) {
      setError('Enter an event code, or load the event list and pick one.');
      return;
    }
    if (!online) {
      setError('You are offline. Connect to the internet to sync an event from the FTC API. Saved schedules still work offline.');
      return;
    }
    setSyncBusy(true);
    try {
      const result = await syncFtcEvent(seasonNum, code);
      await saveEventSync({
        season: result.season,
        event_code: result.eventCode,
        event_name: result.eventName,
        matches: result.matches,
        teams: result.teams,
        synced_by: readScoutName() || 'Scout',
        owner_id: myId,
        synced_at: new Date().toISOString(),
      });
      setEventCode(result.eventCode);
      setCurrentEventKey(eventKey(result.eventCode, result.eventName));
      setSuccess(`${result.eventName} synced: ${result.matches.length} matches and ${result.teams.length} teams. It is saved for every scout at the event and cached on this phone.`);
      toast('Event synced', 'ok');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sync the event. Try again.');
    } finally {
      setSyncBusy(false);
    }
  };

  const openEvent = (key: string) => {
    setCurrentEventKey(key);
    navigate('/');
  };

  const removeSyncedEvent = async (ev: EventInfo) => {
    if (removeBusy) return;
    const label = eventNameOf(ev);
    const ok = window.confirm(
      `Remove "${label}" from the shared event list? This removes the event you added. The official FTC event stays in the Find list, so you can sync it again later.`
    );
    if (!ok) return;
    setError('');
    setSuccess('');
    setRemoveBusy(ev.key);
    try {
      const gone = await removeEvent(ev);
      if (eventCode === ev.code) setEventCode('');
      if (gone) toast('Event removed', 'ok');
      else toast('Your data was removed. Other scouts still have data for this event.', 'info');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the event. Try again.');
    } finally {
      setRemoveBusy('');
    }
  };

  const hasList = eventList !== null && eventList.length > 0;
  const noToday = todayOnly && todayEvents.length === 0;

  return (
    <div className="page">
      <button type="button" className="back-btn" onClick={() => goBack('/')}>
        <Icon name="back" size={20} /> Back
      </button>

      <header className="page-head">
        <span className="kicker">FTC EVENTS API</span>
        <h1 className="page-title">SYNC EVENT</h1>
        <p className="page-sub">
          Pick an event that is already synced, or find another one and pull its official match schedule and team list. The schedule is shared with every scout at the event and saved on this phone for scouting without signal.
        </p>
      </header>

      <form className="panel" onSubmit={(e) => void runSync(e)} noValidate>
        <div className="panel-head">
          <span className="panel-tag">FIND OR TYPE AN EVENT</span>
          <span className="panel-tag panel-tag-right">BIOBUZZ = 2026</span>
        </div>
        <div className="panel-body">
          <div className="sync-tools">
            <button
              type="button"
              className={`btn btn-small sync-today ${todayOnly ? 'is-on' : ''}`}
              onClick={() => void toggleToday()}
              disabled={listBusy}
              aria-pressed={todayOnly}
            >
              <Icon name="calendar" size={17} /> Today
            </button>
            <button type="button" className="btn btn-small btn-ghost sync-find" onClick={() => void loadEvents()} disabled={listBusy}>
              <Icon name="list" size={17} /> {listBusy ? 'Loading events…' : `Find ${seasonOk ? seasonNum : ''} events`}
            </button>
          </div>

          <div className="field-grid">
            <label className="field">
              <span className="field-label">Season</span>
              <input type="text" inputMode="numeric" pattern="[0-9]*" value={season} onChange={(e) => setSeason(digitsOnly(e.target.value))} placeholder="2026" autoComplete="off" maxLength={4} />
            </label>
            <label className="field">
              <span className="field-label">Event code</span>
              <input
                type="text"
                className="code-input code-input-sm"
                value={eventCode}
                onChange={(e) => setEventCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16))}
                placeholder="USMOKC"
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={16}
              />
            </label>
          </div>

          {hasList && (
            <div className="event-browser">
              <label className="field">
                <span className="field-label">Search events ({shownEvents.length} of {eventList!.length})</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Event name, city or code"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </label>

              {noToday ? (
                <>
                  <p className="msg msg-info">No {seasonNum} events today.</p>
                  <button type="button" className="btn btn-ghost btn-block" onClick={() => setTodayOnly(false)}>
                    <Icon name="list" size={18} /> Show all {seasonNum} events ({eventList!.length})
                  </button>
                </>
              ) : shownEvents.length === 0 ? (
                <>
                  <p className="msg msg-info">
                    {todayOnly ? `No ${seasonNum} events today match "${query.trim()}".` : `No ${seasonNum} events match "${query.trim()}".`}
                  </p>
                  {todayOnly && (
                    <button type="button" className="btn btn-ghost btn-block" onClick={() => setTodayOnly(false)}>
                      <Icon name="list" size={18} /> Show all {seasonNum} events ({eventList!.length})
                    </button>
                  )}
                </>
              ) : (
                <>
                  {todayOnly && <p className="field-hint field-hint-left">Events running today ({todayEvents.length}).</p>}
                  <div className="event-rows" role="group" aria-label="Event list">
                    {shownEvents.map((ev) => {
                      const picked = eventCode === ev.code;
                      return (
                        <button
                          key={ev.code}
                          type="button"
                          className={`event-row ${picked ? 'is-picked' : ''}`}
                          onClick={() => setEventCode(ev.code)}
                          aria-pressed={picked}
                        >
                          <span className="event-row-code">{ev.code}</span>
                          <span className="event-row-main">
                            <strong>{ev.name}</strong>
                            <small>{[ev.dates, ev.place].filter(Boolean).join(' · ') || 'Dates not listed'}</small>
                          </span>
                          {picked && <Icon name="check" size={18} />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {error && (
            <p className="msg msg-error" role="alert">
              <Icon name="warning" size={17} /> <span>{error}</span>
            </p>
          )}
          {success && (
            <p className="msg msg-ok" role="status">
              <Icon name="check" size={17} /> {success}
            </p>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={syncBusy}>
            <Icon name="calendar" size={18} /> {syncBusy ? 'Syncing event…' : 'Sync event schedule'}
          </button>
          {success && (
            <Link to="/" className="btn btn-ghost btn-block">
              <Icon name="target" size={18} /> Open the event board
            </Link>
          )}
          <p className="field-hint">Event data comes from the official FTC Events API. Everyone uses one shared key on the server, so you do not need an FTC API login. Manual match entry stays available on the Scout tab.</p>
        </div>
      </form>

      <section className="panel">
        <div className="panel-head">
          <span className="panel-tag">SYNCED EVENTS · EVERYONE</span>
          <span className="panel-tag panel-tag-right">{syncedEvents.length}</span>
        </div>
        <div className="panel-body">
          {syncedEvents.length === 0 ? (
            <p className="msg msg-info">No event synced yet. Find one above and sync it. Every scout at the event then gets the schedule.</p>
          ) : (
            <div className="sync-list">
              {syncedEvents.map((ev) => {
                const s = ev.synced!;
                const isCurrent = ev.key === currentEventKey;
                const removable = canRemoveEvent(ev, matches, myId, readMyEventKeys());
                return (
                  <div key={s.id} className="sync-item">
                    <div className="sync-item-top">
                      <strong>{ev.name || ev.code}</strong>
                      <span className="block-tag block-ink block-sm">{ev.code}</span>
                    </div>
                    <div className="sync-item-meta">
                      Season {s.season} · {s.matches.length} match{s.matches.length === 1 ? '' : 'es'} · {s.teams.length} team{s.teams.length === 1 ? '' : 's'} · synced {relativeTime(s.synced_at)}
                      {s.synced_by ? ` by ${s.synced_by}` : ''}
                      {isCurrent ? ' · on your board now' : ''}
                    </div>
                    <div className="sync-first">
                      {s.matches.slice(0, 4).map((m) => (
                        <span key={m.label} className="sync-chip">
                          {m.label} · {m.red_1}/{m.red_2} v {m.blue_1}/{m.blue_2}
                          {m.scheduled_start ? ` · ${shortTime(m.scheduled_start)}` : ''}
                        </span>
                      ))}
                      {s.matches.length > 4 && <span className="sync-chip sync-chip-more">+{s.matches.length - 4} more</span>}
                    </div>
                    <div className="sync-actions">
                      <button type="button" className={`btn btn-small sync-use ${isCurrent ? 'btn-ghost' : 'btn-primary'}`} onClick={() => openEvent(ev.key)}>
                        <Icon name="target" size={17} /> {isCurrent ? 'Open the event board' : `Use ${eventNameOf(ev)}`}
                      </button>
                      {removable && (
                        <button
                          type="button"
                          className="btn btn-small btn-ghost btn-danger sync-remove"
                          onClick={() => void removeSyncedEvent(ev)}
                          disabled={removeBusy === ev.key}
                          aria-label={`Remove ${eventNameOf(ev)}`}
                        >
                          <Icon name="trash" size={16} /> {removeBusy === ev.key ? 'Removing…' : 'Remove'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
