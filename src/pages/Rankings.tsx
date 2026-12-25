import { useMemo, useState } from 'react';
import { Hex } from '../components/Hex';
import { Icon } from '../components/Icon';
import { Link } from '../lib/router';
import { fmtPts, hexClassFor, teamNickname } from '../lib/format';
import { computeRankings, sortRankings, type SortMode } from '../lib/scoring';
import { useStore } from '../lib/store';

const MODES: { key: SortMode; label: string }[] = [
  { key: 'avg', label: 'Avg points' },
  { key: 'consistency', label: 'Consistency' },
  { key: 'matches', label: 'Matches' },
];

export default function RankingsPage() {
  const { entries, matches, syncing, online, syncError, syncNow } = useStore();
  const [mode, setMode] = useState<SortMode>('avg');

  const stats = useMemo(() => sortRankings(computeRankings(entries), mode), [entries, mode]);

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="page-title">Rankings</h1>
        <p className="page-sub">
          {stats.length === 0
            ? 'Rankings build themselves as soon as the team scouts robots.'
            : `${stats.length} robot${stats.length === 1 ? '' : 's'} ranked from ${entries.length} scout${entries.length === 1 ? '' : 's'} across ${matches.length} match${matches.length === 1 ? '' : 'es'}.`}
        </p>
      </header>

      {stats.length > 0 && (
        <div className="rank-toolbar">
          <div className="seg" role="tablist" aria-label="Sort rankings by">
            {MODES.map((m) => (
              <button key={m.key} type="button" role="tab" aria-selected={mode === m.key} className={`seg-btn ${mode === m.key ? 'active' : ''}`} onClick={() => setMode(m.key)}>
                {m.label}
              </button>
            ))}
          </div>
          <button type="button" className="icon-btn" onClick={syncNow} aria-label="Refresh rankings" disabled={!online}>
            <Icon name="refresh" size={19} className={syncing ? 'spin' : ''} />
          </button>
        </div>
      )}

      {!online && (
        <div className="banner banner-warn" role="status">
          <Icon name="offline" size={18} />
          <span>You are offline. Rankings show the scouts saved on this phone.</span>
        </div>
      )}
      {online && syncError && stats.length > 0 && (
        <div className="banner banner-warn" role="status">
          <Icon name="cloud" size={18} />
          <span>Live refresh failed. Showing saved rankings. Tap refresh to try again.</span>
        </div>
      )}

      {stats.length === 0 ? (
        <div className="card state-card">
          <Hex tone="honey" size={62}>
            <Icon name="podium" size={26} />
          </Hex>
          <h2>No rankings yet</h2>
          <p>Scout a robot and its average points, consistency and match count show up here for the whole team.</p>
          <Link to="/" className="btn btn-primary">
            Start scouting
          </Link>
        </div>
      ) : (
        <div className="rank-list">
          {stats.map((s, i) => {
            const nickname = teamNickname(s.team_number);
            return (
              <article key={s.team_number} className={`card rank-card ${s.team_number === 28874 ? 'is-home' : ''}`}>
                <div className="rank-main">
                  <span className={`rank-num ${i < 3 ? `rank-top rank-${i + 1}` : ''}`}>{i + 1}</span>
                  <Hex tone={s.team_number === 28874 ? 'honey' : 'soft'} size={46} className={`${hexClassFor(s.team_number)} rank-hex`}>
                    {s.team_number}
                  </Hex>
                  <div className="rank-team">
                    <div className="rank-team-num">
                      Team {s.team_number}
                      {s.team_number === 28874 && <span className="home-tag">OUR TEAM</span>}
                    </div>
                    <div className="rank-team-sub">{nickname ?? `${s.avgHiveTips.toFixed(1)} hive tips / match`}</div>
                  </div>
                  <div className="rank-avg">
                    <span className="rank-avg-num">{s.avg.toFixed(1)}</span>
                    <small>avg pts</small>
                  </div>
                </div>
                <div className="rank-stats">
                  <div className="rank-stat rank-stat-consist">
                    <span className="rs-label">Consistency</span>
                    <div className="consist">
                      <span className="consist-track" aria-hidden="true">
                        <i style={{ width: `${s.consistency ?? 0}%` }} />
                      </span>
                      <span className="rs-val">{s.consistency === null ? '—' : `${Math.round(s.consistency)}%`}</span>
                    </div>
                  </div>
                  <div className="rank-stat">
                    <span className="rs-label">Matches</span>
                    <span className="rs-val">{s.matches}</span>
                  </div>
                  <div className="rank-stat">
                    <span className="rs-label">Best</span>
                    <span className="rs-val">{fmtPts(s.best)}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="detail-note">
        Consistency compares each robot to itself: 100% means every scouted match scored the same. A robot needs at least two scouted matches to get a score.
      </p>
    </div>
  );
}
