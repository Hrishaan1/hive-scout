import { Hex, TeamHex } from '../components/Hex';
import { Icon } from '../components/Icon';
import { Link } from '../lib/router';
import { matchTitle, relativeTime, shortDate } from '../lib/format';
import { useStore } from '../lib/store';
import { scoreEntry } from '../lib/scoring';

export default function MatchesPage() {
  const { matches, entries, ready, online, syncError } = useStore();

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="page-title">Matches</h1>
        <p className="page-sub">
          {matches.length === 0
            ? 'Every match you scout lands here for the whole team.'
            : `${matches.length} match${matches.length === 1 ? '' : 'es'} scouted by the team. Tap one to see every robot.`}
        </p>
      </header>

      {syncError && online && (
        <div className="banner banner-error" role="status">
          <Icon name="offline" size={18} />
          <span>Could not refresh from the database. Showing saved data on this phone.</span>
        </div>
      )}

      {matches.length === 0 ? (
        <div className="card state-card">
          <Hex tone="honey" size={62}>
            <Icon name="list" size={24} />
          </Hex>
          <h2>{ready ? 'No matches yet' : 'Loading matches…'}</h2>
          {ready && (
            <>
              <p>Set up the first match and claim a team. It takes about ten seconds.</p>
              <Link to="/" className="btn btn-primary">
                Set up a match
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
              <Link key={m.id} to={`/matches/${m.id}`} className="card match-card match-card-lg">
                <div className="match-top">
                  <div>
                    <div className="match-title">{matchTitle(m)}</div>
                    <div className="match-meta">
                      {m.event_name.trim() || 'Unnamed event'} · {shortDate(m.created_at)}
                      {m.created_by ? ` · by ${m.created_by}` : ''}
                    </div>
                  </div>
                  <span className="match-count">{matchEntries.length}/4 scouted</span>
                </div>
                <div className="match-teams">
                  <TeamHex team={m.red_1} alliance="red" size={42} />
                  <TeamHex team={m.red_2} alliance="red" size={42} />
                  <span className="vs">vs</span>
                  <TeamHex team={m.blue_1} alliance="blue" size={42} />
                  <TeamHex team={m.blue_2} alliance="blue" size={42} />
                  <span className="match-foot">
                    {avg !== null && (
                      <>
                        <strong>{avg}</strong> avg pts
                      </>
                    )}
                  </span>
                  <Icon name="next" size={18} className="match-chevron" />
                </div>
                <div className="match-when">{relativeTime(m.created_at)}</div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
