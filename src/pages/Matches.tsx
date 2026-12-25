import { useMemo } from 'react';
import { TeamTag, BlockTag } from '../components/TeamTag';
import { Icon } from '../components/Icon';
import { Link } from '../lib/router';
import { matchTitle, relativeTime, shortDate } from '../lib/format';
import { eventNameOf, listEvents, matchEventKey } from '../lib/events';
import { useStore } from '../lib/store';
import { scoreEntry } from '../lib/scoring';

export default function MatchesPage() {
  const { matches, entries, ready, online, syncError, events, currentEventKey, setCurrentEventKey } = useStore();

  const eventList = useMemo(() => listEvents(events, matches), [events, matches]);
  const activeEvent = eventList.find((e) => e.key === currentEventKey) ?? eventList[0] ?? null;
  const eventMatches = useMemo(
    () => (activeEvent ? matches.filter((m) => matchEventKey(m) === activeEvent.key) : []),
    [matches, activeEvent]
  );

  return (
    <div className="page">
      <header className="page-head">
        <span className="kicker">SHARED MATCH LOG</span>
        <h1 className="page-title">MATCHES</h1>
        <p className="page-sub">
          {!activeEvent
            ? 'Every match anyone scouts lands here, one event at a time.'
            : eventMatches.length === 0
              ? `No matches scouted yet for ${eventNameOf(activeEvent)}. Set up the first one on the Scout tab.`
              : `${eventMatches.length} match${eventMatches.length === 1 ? '' : 'es'} for ${eventNameOf(activeEvent)}, from every scout at the event. Tap one to open the full scorecard.`}
        </p>
      </header>

      {eventList.length > 0 && (
        <label className="field event-pick">
          <span className="field-label">Event</span>
          <select value={activeEvent?.key ?? ''} onChange={(e) => setCurrentEventKey(e.target.value)}>
            {eventList.map((ev) => (
              <option key={ev.key} value={ev.key}>
                {ev.name}
                {ev.code ? ` · ${ev.code}` : ''}
                {ev.season ? ` · ${ev.season}` : ''}
              </option>
            ))}
          </select>
        </label>
      )}

      {syncError && online && (
        <div className="banner banner-error" role="status">
          <Icon name="offline" size={18} />
          <span>Could not refresh from the database. Showing saved data on this phone.</span>
        </div>
      )}

      {eventMatches.length === 0 ? (
        <div className="panel state-card">
          <BlockTag tone="amber" size="lg">
            Q0
          </BlockTag>
          <h2>{ready ? 'No matches yet' : 'Loading matches…'}</h2>
          {ready && (
            <>
              <p>
                {activeEvent
                  ? 'Set up the first match for this event on the Scout tab. Sync the event schedule or type the four team numbers by hand.'
                  : 'Sync an FTC event or set up a match by hand. Everyone at the event then shares the same match list.'}
              </p>
              <Link to="/" className="btn btn-primary">
                <Icon name="target" size={18} /> Set up a match
              </Link>
            </>
          )}
        </div>
      ) : (
        <div className="match-list">
          {eventMatches.map((m) => {
            const matchEntries = entries.filter((e) => e.match_id === m.id);
            const robotCount = new Set(matchEntries.map((e) => e.team_number)).size;
            const avg = matchEntries.length
              ? Math.round(matchEntries.reduce((sum, e) => sum + scoreEntry(e).total, 0) / matchEntries.length)
              : null;
            return (
              <Link key={m.id} to={`/matches/${m.id}`} className="match-card match-card-lg">
                <BlockTag tone="ink" size="lg">
                  {matchTitle(m)}
                </BlockTag>
                <div className="match-card-main">
                  <div className="match-meta">
                    {m.event_name.trim() || 'Unnamed event'} · {relativeTime(m.created_at)}
                    {m.created_by ? ` · by ${m.created_by}` : ''}
                  </div>
                  <div className="match-teams">
                    <TeamTag team={m.red_1} tone="red" size={40} />
                    <TeamTag team={m.red_2} tone="red" size={40} />
                    <span className="vs">V</span>
                    <TeamTag team={m.blue_1} tone="blue" size={40} />
                    <TeamTag team={m.blue_2} tone="blue" size={40} />
                  </div>
                  <div className="match-card-stats">
                    <span className="stamp">
                      {robotCount}/4 scouted{matchEntries.length > robotCount ? ` · ${matchEntries.length} scouts` : ''}
                    </span>
                    {avg !== null && (
                      <span className="match-avg">
                        <strong>{avg}</strong> AVG PTS
                      </span>
                    )}
                    <span className="match-date">{shortDate(m.created_at)}</span>
                  </div>
                </div>
                <div className="match-card-right">
                  <Icon name="next" size={18} />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
