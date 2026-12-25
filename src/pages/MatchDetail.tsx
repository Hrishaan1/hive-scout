import { useMemo } from 'react';
import { TeamTag, BlockTag } from '../components/TeamTag';
import { Icon } from '../components/Icon';
import { Link, goBack } from '../lib/router';
import { initialsOf, matchTitle, relativeTime, scoutLine, shortDate, teamNickname } from '../lib/format';
import { getScoutId } from '../lib/settings';
import { scoreEntry } from '../lib/scoring';
import { useStore } from '../lib/store';
import type { Alliance, MatchRow } from '../lib/db';

function TeamCard({ match, team, alliance, myScoutId }: { match: MatchRow; team: number; alliance: Alliance; myScoutId: string }) {
  const { entries } = useStore();
  const list = entries
    .filter((e) => e.match_id === match.id && e.team_number === team)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const mine = list.find((e) => e.scout_id === myScoutId);
  const nickname = teamNickname(team);
  const top = list.reduce((max, e) => Math.max(max, scoreEntry(e).total), 0);

  return (
    <div className={`team-result team-result-${alliance} ${list.length === 0 ? 'empty' : ''}`}>
      <div className="tr-head">
        <TeamTag team={team} tone={alliance} size={48} />
        <div className="tr-team">
          <div className="tr-num">TEAM {team}</div>
          <div className="tr-name">{nickname ?? (list.length === 0 ? 'Not scouted yet' : `${alliance} alliance`)}</div>
        </div>
        {list.length > 0 && (
          <div className="tr-score">
            <span className="tr-score-num">{top}</span>
            <small>{list.length > 1 ? `TOP · ${list.length} SCOUTS` : 'PTS'}</small>
          </div>
        )}
      </div>

      {list.map((entry) => {
        const score = scoreEntry(entry);
        return (
          <div key={entry.id} className="entry-block">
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
              <span className="tr-scout">
                <BlockTag tone={alliance === 'red' ? 'red' : 'blue'} size="sm">
                  {initialsOf(entry.scout_name)}
                </BlockTag>{' '}
                {scoutLine(entry)} · {relativeTime(entry.updated_at)}
              </span>
              {entry.scout_id === myScoutId && (
                <Link to={`/scout/${match.id}/${team}`} className="text-link">
                  <Icon name="edit" size={15} /> Edit
                </Link>
              )}
            </div>
          </div>
        );
      })}

      <Link to={`/scout/${match.id}/${team}`} className="btn btn-ghost btn-small btn-block entry-add">
        <Icon name={mine ? 'edit' : 'plus'} size={18} /> {mine ? 'EDIT YOUR SCOUT' : `SCOUT TEAM ${team}`}
      </Link>
    </div>
  );
}

export default function MatchDetailPage({ matchId }: { matchId: string }) {
  const { matches, entries, ready } = useStore();
  const myScoutId = useMemo(() => getScoutId(), []);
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
              <p>This match is not on the event board yet. Check your signal, then open Matches again.</p>
              <Link to="/matches" className="btn btn-primary">
                All matches
              </Link>
            </>
          )}
        </div>
      </div>
    );
  }

  const robotCount = new Set(entries.filter((e) => e.match_id === match.id).map((e) => e.team_number)).size;

  return (
    <div className="page match-detail">
      <button type="button" className="back-btn" onClick={() => goBack('/matches')}>
        <Icon name="back" size={20} /> Back
      </button>

      <header className="page-head detail-head">
        <span className="kicker">SCORECARD · {robotCount}/4 ROBOTS</span>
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
          <TeamCard match={match} team={match.red_1} alliance="red" myScoutId={myScoutId} />
          <TeamCard match={match} team={match.red_2} alliance="red" myScoutId={myScoutId} />
        </div>
      </section>

      <section className="alliance-block" aria-label="Blue alliance">
        <div className="alliance-head alliance-blue">
          <span className="alliance-bar" aria-hidden="true" />
          <h2>BLUE ALLIANCE</h2>
        </div>
        <div className="alliance-teams">
          <TeamCard match={match} team={match.blue_1} alliance="blue" myScoutId={myScoutId} />
          <TeamCard match={match} team={match.blue_2} alliance="blue" myScoutId={myScoutId} />
        </div>
      </section>

      <p className="detail-note">
        Every scout at the event can add a score for any robot. Entries from all scouts add to the same event rankings. BIOBUZZ match points: LEAVE 3, PARK 5, HIVE TIP 20, scoring elements 2, FLOWER bonus 5, FLOWER elements 2. Fouls add points to the other alliance.
      </p>
    </div>
  );
}
