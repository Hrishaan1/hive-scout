import { TeamTag, BlockTag } from '../components/TeamTag';
import { Icon } from '../components/Icon';
import { Link, goBack } from '../lib/router';
import { entryFor, matchTitle, relativeTime, shortDate, teamNickname } from '../lib/format';
import { scoreEntry } from '../lib/scoring';
import { useStore } from '../lib/store';
import type { Alliance, MatchRow } from '../lib/db';

function TeamCard({ match, team, alliance }: { match: MatchRow; team: number; alliance: Alliance }) {
  const { entries } = useStore();
  const entry = entryFor(entries, match.id, team);
  const nickname = teamNickname(team);

  if (!entry) {
    return (
      <div className={`team-result team-result-${alliance} empty`}>
        <div className="tr-head">
          <TeamTag team={team} tone={alliance} size={48} />
          <div className="tr-team">
            <div className="tr-num">TEAM {team}</div>
            <div className="tr-name">{nickname ?? 'Not scouted yet'}</div>
          </div>
        </div>
        <Link to={`/scout/${match.id}/${team}`} className="btn btn-ghost btn-small btn-block">
          <Icon name="plus" size={18} /> SCOUT TEAM {team}
        </Link>
      </div>
    );
  }

  const score = scoreEntry(entry);
  return (
    <div className={`team-result team-result-${alliance}`}>
      <div className="tr-head">
        <TeamTag team={team} tone={alliance} size={48} />
        <div className="tr-team">
          <div className="tr-num">TEAM {team}</div>
          <div className="tr-name">{nickname ?? `${alliance} alliance`}</div>
        </div>
        <div className="tr-score">
          <span className="tr-score-num">{score.total}</span>
          <small>PTS</small>
        </div>
      </div>

      <div className="tr-grid">
        <div className="tr-stat">
          <span>AUTO</span>
          <strong>{score.auto}</strong>
        </div>
        <div className="tr-stat">
          <span>TELEOP</span>
          <strong>{score.teleop}</strong>
        </div>
        <div className="tr-stat">
          <span>END</span>
          <strong>{score.end}</strong>
        </div>
        <div className="tr-stat">
          <span>HIVE TIPS</span>
          <strong>{score.hiveTips}</strong>
        </div>
        <div className="tr-stat">
          <span>FLOWERS</span>
          <strong>{score.flowers}</strong>
        </div>
        <div className={`tr-stat ${score.penaltyPoints > 0 ? 'tr-foul' : ''}`}>
          <span>FOULS</span>
          <strong>
            {entry.minor_fouls}m · {entry.major_fouls}M
          </strong>
        </div>
      </div>

      {entry.notes && <p className="tr-notes">“{entry.notes}”</p>}

      <div className="tr-foot">
        <span>
          {entry.scout_name ? `Scouted by ${entry.scout_name}` : 'Scouted'} · {relativeTime(entry.updated_at)}
        </span>
        <Link to={`/scout/${match.id}/${team}`} className="text-link">
          <Icon name="edit" size={15} /> Edit
        </Link>
      </div>
    </div>
  );
}

export default function MatchDetailPage({ matchId }: { matchId: string }) {
  const { matches, entries, ready } = useStore();
  const match = matches.find((m) => m.id === matchId);

  if (!match) {
    return (
      <div className="page">
        <button type="button" className="back-btn" onClick={() => goBack('/matches')}>
          <Icon name="back" size={20} /> Back
        </button>
        <div className="panel state-card">
          <BlockTag tone="ink" size="lg">
            ?
          </BlockTag>
          <h2>{ready ? 'Match not found' : 'Loading match…'}</h2>
          {ready && (
            <>
              <p>This match is not on your team's board yet. Check your signal, then open Matches again.</p>
              <Link to="/matches" className="btn btn-primary">
                All matches
              </Link>
            </>
          )}
        </div>
      </div>
    );
  }

  const scouted = entries.filter((e) => e.match_id === match.id).length;

  return (
    <div className="page match-detail">
      <button type="button" className="back-btn" onClick={() => goBack('/matches')}>
        <Icon name="back" size={20} /> Back
      </button>

      <header className="page-head detail-head">
        <span className="kicker">SCORECARD · {scouted}/4 ROBOTS</span>
        <h1 className="page-title">{matchTitle(match)}</h1>
        <p className="page-sub">
          {match.event_name.trim() || 'Unnamed event'} · {shortDate(match.created_at)}
          {match.created_by ? ` · set up by ${match.created_by}` : ''}
        </p>
      </header>

      <section className="alliance-block" aria-label="Red alliance">
        <div className="alliance-head alliance-red">
          <span className="alliance-bar" aria-hidden="true" />
          <h2>RED ALLIANCE</h2>
        </div>
        <div className="alliance-teams">
          <TeamCard match={match} team={match.red_1} alliance="red" />
          <TeamCard match={match} team={match.red_2} alliance="red" />
        </div>
      </section>

      <section className="alliance-block" aria-label="Blue alliance">
        <div className="alliance-head alliance-blue">
          <span className="alliance-bar" aria-hidden="true" />
          <h2>BLUE ALLIANCE</h2>
        </div>
        <div className="alliance-teams">
          <TeamCard match={match} team={match.blue_1} alliance="blue" />
          <TeamCard match={match} team={match.blue_2} alliance="blue" />
        </div>
      </section>

      <p className="detail-note">
        BIOBUZZ match points: LEAVE 3, PARK 5, HIVE TIP 20, scoring elements 2, FLOWER bonus 5, FLOWER elements 2. Fouls add points to the other alliance.
      </p>
    </div>
  );
}
