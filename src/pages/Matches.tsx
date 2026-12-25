import { TeamTag, BlockTag } from '../components/TeamTag';
import { Icon } from '../components/Icon';
import { Link } from '../lib/router';
import { matchTitle, relativeTime, shortDate } from '../lib/format';
import { useStore } from '../lib/store';
import { scoreEntry } from '../lib/scoring';

export default function MatchesPage() {
  const { team, matches, entries, ready, online, syncError } = useStore();

  return (
    <div className="page">
      <header className="page-head">
        <span className="kicker">{team ? `${team.name.toUpperCase()} · SCOUT LOG` : 'SCOUT LOG'}</span>
        <h1 className="page-title">MATCHES</h1>
        <p className="page-sub">
          {matches.length === 0
            ? 'Every match your team scouts lands here. Tap one to see all four robots.'
            : `${matches.length} match${matches.length === 1 ? '' : 'es'} scouted by your team. Tap one to open the full scorecard.`}
        </p>
      </header>

      {syncError && online && (
        <div className="banner banner-error" role="status">
          <Icon name="offline" size={18} />
          <span>Could not refresh from the database. Showing saved data on this phone.</span>
        </div>
      )}

      {matches.length === 0 ? (
        <div className="panel state-card">
          <BlockTag tone="amber" size="lg">
            Q0
          </BlockTag>
          <h2>{ready ? 'No matches yet' : 'Loading matches…'}</h2>
          {ready && (
            <>
              <p>Set up the first match on the Scout tab. Sync your event or type the four team numbers by hand.</p>
              <Link to="/" className="btn btn-primary">
                <Icon name="target" size={18} /> Set up a match
              </Link>
            </>
          )}
        </div>
      ) : (
        <div className="match-list">
          {matches.map((m) => {
            const matchEntries = entries.filter((e) => e.match_id === m.id);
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
                    <span className="stamp">{matchEntries.length}/4 scouted</span>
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
