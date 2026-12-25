import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { Link, goBack, navigate } from '../lib/router';
import { fetchEvents, syncFtcEvent, type FtcEventInfo } from '../lib/ftc';
import { eventKey, eventNameOf, listEvents } from '../lib/events';
import { relativeTime, shortTime } from '../lib/format';
import { readScoutName } from '../lib/settings';
import { useStore } from '../lib/store';
import { toast } from '../lib/toast';

const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 4);

export default function SyncPage() {
  const { events, matches, online, saveEventSync, setCurrentEventKey, currentEventKey } = useStore();
  const [season, setSeason] = useState('2026');
  const [eventCode, setEventCode] = useState('');
  const [eventList, setEventList] = useState<FtcEventInfo[] | null>(null);
  const [listBusy, setListBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const seasonNum = Number(season);
  const seasonOk = Number.isInteger(seasonNum) && seasonNum >= 2020 && seasonNum <= 2100;

  const syncedEvents = useMemo(() => listEvents(events, matches).filter((e) => e.synced), [events, matches]);

  const loadEvents = async () => {
    setError('');
    setSuccess('');
    if (!seasonOk) {
      setError('Enter a valid season year, for example 2026.');
      return;
    }
    if (!online) {
      setError('You are offline. Connect to the internet to load events from the FTC API. Synced events still work offline.');
      return;
    }
    setListBusy(true);
    try {
      const list = await fetchEvents(seasonNum);
      setEventList(list);
      if (list.length === 0) setError(`The FTC API returned no events for the ${seasonNum} season yet.`);
      else toast(`${list.length} events loaded for ${seasonNum}`, 'info');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load events from the FTC API.');
    } finally {
      setListBusy(false);
    }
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

      <section className="panel">
        <div className="panel-head">
          <span className="panel-tag">SYNCED EVENTS · EVERYONE</span>
          <span className="panel-tag panel-tag-right">{syncedEvents.length}</span>
        </div>
        <div className="panel-body">
          {syncedEvents.length === 0 ? (
            <p className="msg msg-info">No event synced yet. Find one below and sync it. Every scout at the event then gets the schedule.</p>
          ) : (
            <div className="sync-list">
              {syncedEvents.map((ev) => {
                const s = ev.synced!;
                const isCurrent = ev.key === currentEventKey;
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
                    <button type="button" className={`btn btn-small btn-block ${isCurrent ? 'btn-ghost' : 'btn-primary'}`} onClick={() => openEvent(ev.key)}>
                      <Icon name="target" size={17} /> {isCurrent ? 'Open the event board' : `Use ${eventNameOf(ev)}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <form className="panel" onSubmit={(e) => void runSync(e)} noValidate>
        <div className="panel-head">
          <span className="panel-tag">FIND OR TYPE AN EVENT</span>
          <span className="panel-tag panel-tag-right">BIOBUZZ = 2026</span>
        </div>
        <div className="panel-body">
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

          <button type="button" className="btn btn-ghost btn-block" onClick={() => void loadEvents()} disabled={listBusy}>
            <Icon name="list" size={18} /> {listBusy ? 'Loading events…' : `Find ${seasonOk ? seasonNum : ''} events`}
          </button>

          {eventList && eventList.length > 0 && (
            <label className="field">
              <span className="field-label">Pick an event ({eventList.length} found)</span>
              <select value={eventCode} onChange={(e) => setEventCode(e.target.value)}>
                <option value="">Choose an event…</option>
                {eventList.map((ev) => (
                  <option key={ev.code} value={ev.code}>
                    {ev.code} · {ev.name}
                    {ev.place ? ` · ${ev.place}` : ''}
                  </option>
                ))}
              </select>
            </label>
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
    </div>
  );
}
