import { useMemo, useState } from 'react';
import { TeamTag, BlockTag } from '../components/TeamTag';
import { Icon } from '../components/Icon';
import { Link } from '../lib/router';
import { fmtPts, teamNickname } from '../lib/format';
import { computeRankings, sortRankings, type SortMode } from '../lib/scoring';
import { useStore } from '../lib/store';

const MODES: { key: SortMode; label: string }[] = [
  { key: 'avg', label: 'Average' },
  { key: 'consistency', label: 'Consistency' },
  { key: 'matches', label: 'Matches' },
];

export default function RankingsPage() {
  const { team, entries, matches, syncing, online, syncError, syncNow } = useStore();
  const [mode, setMode] = useState<SortMode>('avg');

  const stats = useMemo(() => sortRankings(computeRankings(entries), mode), [entries, mode]);

  return (
    <div className="page">
      <header className="page-head">
        <span className="kicker">{team ? `${team.name.toUpperCase()} · BOARD` : 'BOARD'}</span>
        <h1 className="page-title">RANKINGS</h1>
        <p className="page-sub">
          {stats.length === 0
            ? 'The board fills in as soon as your team scouts robots.'
            : `${stats.length} robot${stats.length === 1 ? '' : 's'} from ${entries.length} scout${entries.length === 1 ? '' : 's'} across ${matches.length} match${matches.length === 1 ? '' : 'es'}.`}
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
          <span>You are offline. The board shows the scouts saved on this phone.</span>
        </div>
      )}
      {online && syncError && stats.length > 0 && (
        <div className="banner banner-warn" role="status">
          <Icon name="cloud" size={18} />
          <span>Live refresh failed. Showing saved rankings. Tap refresh to try again.</span>
        </div>
      )}

      {stats.length === 0 ? (
        <div className="panel state-card">
          <BlockTag tone="amber" size="lg">
            #1
          </BlockTag>
          <h2>No rankings yet</h2>
          <p>Scout a robot and its average points, consistency and match count show up here for everyone on your team.</p>
          <Link to="/" className="btn btn-primary">
            <Icon name="target" size={18} /> Start scouting
          </Link>
        </div>
      ) : (
        <div className="rank-list">
          <div className="rank-list-head" aria-hidden="true">
            <span>RK</span>
            <span>ROBOT</span>
            <span>AVG</span>
          </div>
          {stats.map((s, i) => {
            const nickname = teamNickname(s.team_number);
            const isHome = s.team_number === 28874;
            return (
              <article key={s.team_number} className={`rank-card ${isHome ? 'is-home' : ''}`}>
                <div className="rank-main">
                  <span className={`rank-num ${i < 3 ? `rank-top rank-${i + 1}` : ''}`}>{i + 1}</span>
                  <TeamTag team={s.team_number} tone={isHome ? 'amber' : 'ink'} size={48} />
                  <div className="rank-team">
                    <div className="rank-team-num">
                      TEAM {s.team_number}
                      {isHome && <BlockTag tone="amber" size="sm">OUR TEAM</BlockTag>}
                    </div>
                    <div className="rank-team-sub">{nickname ?? `${s.avgHiveTips.toFixed(1)} hive tips / match`}</div>
                  </div>
                  <div className="rank-avg">
                    <span className="rank-avg-num">{s.avg.toFixed(1)}</span>
                    <small>AVG PTS</small>
                  </div>
                </div>
                <div className="rank-stats">
                  <div className="rank-stat rank-stat-consist">
                    <span className="rs-label">CONSISTENCY</span>
                    <div className="consist">
                      <span className="consist-track" aria-hidden="true">
                        <i style={{ width: `${s.consistency ?? 0}%` }} />
                      </span>
                      <span className="rs-val">{s.consistency === null ? '—' : `${Math.round(s.consistency)}%`}</span>
                    </div>
                  </div>
                  <div className="rank-stat">
                    <span className="rs-label">MATCHES</span>
                    <span className="rs-val">{s.matches}</span>
                  </div>
                  <div className="rank-stat">
                    <span className="rs-label">BEST</span>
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
