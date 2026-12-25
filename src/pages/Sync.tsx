import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { Link, goBack } from '../lib/router';
import { fetchEvents, FtcApiError, syncFtcEvent, type FtcEventInfo } from '../lib/ftc';
import { relativeTime, shortTime } from '../lib/format';
import { readCreds, readScoutName } from '../lib/settings';
import { useStore } from '../lib/store';
import { toast } from '../lib/toast';

const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 4);

export default function SyncPage() {
  const { team, events, online, saveEventSync } = useStore();
  const creds = readCreds();
  const [season, setSeason] = useState('2026');
  const [eventCode, setEventCode] = useState('');
  const [eventList, setEventList] = useState<FtcEventInfo[] | null>(null);
  const [listBusy, setListBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [error, setError] = useState('');
  const [needsCreds, setNeedsCreds] = useState(false);
  const [success, setSuccess] = useState('');

  const seasonNum = Number(season);
  const seasonOk = Number.isInteger(seasonNum) && seasonNum >= 2020 && seasonNum <= 2100;

  const syncedKeys = useMemo(() => new Set(events.map((e) => `${e.season}:${e.event_code}`)), [events]);

  const loadEvents = async () => {
    setError('');
    setSuccess('');
    setNeedsCreds(false);
    const c = readCreds();
    if (!c) {
      setNeedsCreds(true);
      setError('Add your FTC API username and token in Settings first.');
      return;
    }
    if (!seasonOk) {
      setError('Enter a valid season year, for example 2026.');
      return;
    }
    setListBusy(true);
    try {
      const list = await fetchEvents(seasonNum, c);
      setEventList(list);
      if (list.length === 0) setError(`The FTC API returned no events for the ${seasonNum} season yet.`);
      else toast(`${list.length} events loaded for ${seasonNum}`, 'info');
    } catch (err) {
      if (err instanceof FtcApiError && (err.status === 401 || err.status === 403)) setNeedsCreds(true);
      setError(err instanceof Error ? err.message : 'Could not load events from the FTC API.');
    } finally {
      setListBusy(false);
    }
  };

  const runSync = async (e?: FormEvent) => {
    e?.preventDefault();
    if (syncBusy || !team) return;
    setError('');
    setSuccess('');
    setNeedsCreds(false);
    const c = readCreds();
    if (!c) {
      setNeedsCreds(true);
      setError('Add your FTC API username and token in Settings first.');
      return;
    }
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
      const result = await syncFtcEvent(seasonNum, code, c);
      await saveEventSync({
        team_id: team.id,
        season: result.season,
        event_code: result.eventCode,
        event_name: result.eventName,
        matches: result.matches,
        teams: result.teams,
        synced_by: readScoutName() || 'Scout',
        synced_at: new Date().toISOString(),
      });
      setEventCode(result.eventCode);
      setSuccess(`${result.eventName} synced: ${result.matches.length} matches and ${result.teams.length} teams. It is saved for ${team.name} and cached on this phone.`);
      toast('Event synced', 'ok');
    } catch (err) {
      if (err instanceof FtcApiError && (err.status === 401 || err.status === 403)) setNeedsCreds(true);
      setError(err instanceof Error ? err.message : 'Could not sync the event. Try again.');
    } finally {
      setSyncBusy(false);
    }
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
          Pull the official match schedule and team list for an event. FirstPick fills each match's number and four teams for you. The schedule is shared with your team and saved on this phone for scouting without signal.
        </p>
      </header>

      {!creds && (
        <div className="msg msg-warn" role="status">
          <Icon name="warning" size={17} />
          <span>
            No FTC API credentials on this phone. <Link to="/settings" className="text-link">Add them in Settings</Link> to sync an event. Manual match entry still works.
          </span>
        </div>
      )}

      <form className="panel" onSubmit={(e) => void runSync(e)} noValidate>
        <div className="panel-head">
          <span className="panel-tag">EVENT LOOKUP</span>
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
              <Icon name="warning" size={17} />
              <span>
                {error}{' '}
                {needsCreds && (
                  <Link to="/settings" className="text-link">
                    Open Settings
                  </Link>
                )}
              </span>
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
          <p className="field-hint">
            Uses GET /v2.0/&#123;season&#125;/events, /matches/&#123;eventCode&#125; and /teams?eventCode= with your credentials.
          </p>
        </div>
      </form>

      <section className="panel">
        <div className="panel-head">
          <span className="panel-tag">SYNCED FOR {team?.name.toUpperCase() ?? 'YOUR TEAM'}</span>
          <span className="panel-tag panel-tag-right">{events.length}</span>
        </div>
        <div className="panel-body">
          {events.length === 0 ? (
            <p className="msg msg-info">
              No event synced yet. Sync one here and every teammate on your team gets the schedule on their phone.
            </p>
          ) : (
            <div className="sync-list">
              {events.map((ev) => (
                <div key={ev.id} className="sync-item">
                  <div className="sync-item-top">
                    <strong>{ev.event_name || ev.event_code}</strong>
                    <span className="block-tag block-ink block-sm">{ev.event_code}</span>
                  </div>
                  <div className="sync-item-meta">
                    Season {ev.season} · {ev.matches.length} match{ev.matches.length === 1 ? '' : 'es'} · {ev.teams.length} team{ev.teams.length === 1 ? '' : 's'} · synced {relativeTime(ev.synced_at)}
                    {ev.synced_by ? ` by ${ev.synced_by}` : ''}
                    {syncedKeys.has(`${ev.season}:${ev.event_code}`) ? ' · cached on this phone' : ''}
                  </div>
                  <div className="sync-first">
                    {ev.matches.slice(0, 4).map((m) => (
                      <span key={m.label} className="sync-chip">
                        {m.label} · {m.red_1}/{m.red_2} v {m.blue_1}/{m.blue_2}
                        {m.scheduled_start ? ` · ${shortTime(m.scheduled_start)}` : ''}
                      </span>
                    ))}
                    {ev.matches.length > 4 && <span className="sync-chip sync-chip-more">+{ev.matches.length - 4} more</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
          {events.length > 0 && (
            <Link to="/" className="btn btn-primary btn-block">
              <Icon name="target" size={18} /> Scout from the schedule
            </Link>
          )}
        </div>
      </section>

      <p className="detail-note">Manual match entry stays available on the Scout tab when no event is synced.</p>
    </div>
  );
}
