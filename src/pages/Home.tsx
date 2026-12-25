import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Hex, TeamHex } from '../components/Hex';
import { Icon } from '../components/Icon';
import { Link, navigate } from '../lib/router';
import { entryFor, matchTitle, parseTeam, shortDate } from '../lib/format';
import { computeRankings } from '../lib/scoring';
import { useStore } from '../lib/store';
import type { MatchRow } from '../lib/db';
import { toast } from '../lib/toast';

const NAME_KEY = 'hive_scout_name_v1';
const EVENT_KEY = 'hive_scout_event_v1';

function readStored(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 5);

export default function HomePage() {
  const { matches, entries, pending, saveMatch } = useStore();
  const [name, setName] = useState(() => readStored(NAME_KEY));
  const [eventName, setEventName] = useState(() => readStored(EVENT_KEY));
  const [matchNumber, setMatchNumber] = useState('');
  const [red1, setRed1] = useState('');
  const [red2, setRed2] = useState('');
  const [blue1, setBlue1] = useState('');
  const [blue2, setBlue2] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState('');

  const slots = useMemo(
    () => [
      { key: 'red1', label: 'Red 1', alliance: 'red' as const, number: parseTeam(red1) },
      { key: 'red2', label: 'Red 2', alliance: 'red' as const, number: parseTeam(red2) },
      { key: 'blue1', label: 'Blue 1', alliance: 'blue' as const, number: parseTeam(blue1) },
      { key: 'blue2', label: 'Blue 2', alliance: 'blue' as const, number: parseTeam(blue2) },
    ],
    [red1, red2, blue1, blue2]
  );

  const numbers = slots.map((s) => s.number);
  const allFilled = numbers.every((n): n is number => n !== null);
  const hasDuplicates = allFilled && new Set(numbers).size !== 4;

  useEffect(() => {
    if (selected !== null && !numbers.includes(selected)) setSelected(null);
  }, [numbers, selected]);

  const events = useMemo(() => {
    const set = new Set<string>();
    for (const m of matches) if (m.event_name.trim()) set.add(m.event_name.trim());
    return [...set].slice(0, 8);
  }, [matches]);

  const teamCount = useMemo(() => new Set(entries.map((e) => e.team_number)).size, [entries]);
  const rankingsReady = useMemo(() => computeRankings(entries).length, [entries]);

  const existingMatch = useMemo(() => {
    const ev = eventName.trim().toLowerCase();
    const mn = matchNumber.trim().toLowerCase();
    if (!mn || !allFilled || hasDuplicates) return undefined;
    return matches.find(
      (m) =>
        m.match_number.trim().toLowerCase() === mn &&
        m.event_name.trim().toLowerCase() === ev &&
        m.red_1 === numbers[0] &&
        m.red_2 === numbers[1] &&
        m.blue_1 === numbers[2] &&
        m.blue_2 === numbers[3]
    );
  }, [matches, eventName, matchNumber, allFilled, hasDuplicates, numbers]);

  const existingEntry = existingMatch && selected ? entryFor(entries, existingMatch.id, selected) : undefined;

  const recentMatches = matches.slice(0, 3);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!matchNumber.trim()) return setError('Add the match number (for example Q12 or 42).');
    if (!allFilled) return setError('Fill in all four team numbers.');
    if (hasDuplicates) return setError('Each of the four teams must be different. A team cannot be on both alliances.');
    if (selected === null) return setError('Pick the team you are scouting.');
    setError('');

    const cleanName = name.trim().slice(0, 24);
    const cleanEvent = eventName.trim().slice(0, 60);
    writeStored(NAME_KEY, cleanName);
    writeStored(EVENT_KEY, cleanEvent);

    let matchId: string;
    if (existingMatch) {
      matchId = existingMatch.id;
    } else {
      const row: MatchRow = {
        id: crypto.randomUUID(),
        event_name: cleanEvent,
        match_number: matchNumber.trim().slice(0, 12),
        red_1: numbers[0] as number,
        red_2: numbers[1] as number,
        blue_1: numbers[2] as number,
        blue_2: numbers[3] as number,
        created_by: cleanName,
        created_at: new Date().toISOString(),
      };
      saveMatch(row);
      matchId = row.id;
      toast(navigator.onLine ? 'Match created' : 'Match saved on this phone — will sync when online', navigator.onLine ? 'ok' : 'warn');
    }
    navigate(`/scout/${matchId}/${selected}`);
  };

  return (
    <div className="page home">
      <section className="hero">
        <span className="eyebrow">
          <span className="eyebrow-dot" aria-hidden="true" /> BIOBUZZ · 2026–27
        </span>
        <h1 className="hero-title">
          Scout every match.
          <br />
          <span className="grad">Tip the hive.</span>
        </h1>
        <p className="hero-sub">
          Fast one-thumb scouting for every robot in the room. POLLEN, NECTAR, HIVE TIPS and FLOWERS — saved to the team database the moment you tap.
        </p>
      </section>

      <section className="stat-row" aria-label="Season at a glance">
        <div className="stat">
          <span className="stat-num">{teamCount}</span>
          <span className="stat-label">Teams scouted</span>
        </div>
        <div className="stat">
          <span className="stat-num">{matches.length}</span>
          <span className="stat-label">Matches</span>
        </div>
        <div className={`stat ${pending > 0 ? 'stat-warn' : ''}`}>
          <span className="stat-num">{pending}</span>
          <span className="stat-label">Waiting to sync</span>
        </div>
      </section>

      <form className="card setup-card" onSubmit={onSubmit} noValidate>
        <div className="card-head">
          <span className="step-badge">1</span>
          <h2>Set up a match</h2>
        </div>

        <div className="field-grid">
          <label className="field span-2">
            <span className="field-label">Event name</span>
            <input
              type="text"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder="e.g. Canton Qualifier"
              list="event-list"
              autoComplete="off"
              maxLength={60}
            />
            <datalist id="event-list">
              {events.map((ev) => (
                <option key={ev} value={ev} />
              ))}
            </datalist>
          </label>

          <label className="field">
            <span className="field-label">Match number</span>
            <input
              type="text"
              value={matchNumber}
              onChange={(e) => setMatchNumber(e.target.value)}
              placeholder="Q12"
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={12}
              required
            />
          </label>

          <label className="field">
            <span className="field-label">Your name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Optional"
              autoComplete="off"
              maxLength={24}
            />
          </label>
        </div>

        <div className="team-fields">
          <div className="field-label row-label">
            <span className="dot dot-red" aria-hidden="true" /> Red alliance
          </div>
          <div className="field-grid">
            <label className="field field-team">
              <span className="field-label">Red 1</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={red1}
                onChange={(e) => setRed1(digitsOnly(e.target.value))}
                placeholder="0000"
                autoComplete="off"
                maxLength={5}
              />
            </label>
            <label className="field field-team">
              <span className="field-label">Red 2</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={red2}
                onChange={(e) => setRed2(digitsOnly(e.target.value))}
                placeholder="0000"
                autoComplete="off"
                maxLength={5}
              />
            </label>
          </div>
          <div className="field-label row-label">
            <span className="dot dot-blue" aria-hidden="true" /> Blue alliance
          </div>
          <div className="field-grid">
            <label className="field field-team">
              <span className="field-label">Blue 1</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={blue1}
                onChange={(e) => setBlue1(digitsOnly(e.target.value))}
                placeholder="0000"
                autoComplete="off"
                maxLength={5}
              />
            </label>
            <label className="field field-team">
              <span className="field-label">Blue 2</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={blue2}
                onChange={(e) => setBlue2(digitsOnly(e.target.value))}
                placeholder="0000"
                autoComplete="off"
                maxLength={5}
              />
            </label>
          </div>
        </div>

        <div className="card-head picker-head">
          <span className="step-badge">2</span>
          <h2>Who are you scouting?</h2>
        </div>
        <div className="team-picker" role="group" aria-label="Pick the team you are scouting">
          {slots.map((slot) => {
            const disabled = slot.number === null || hasDuplicates;
            const isSelected = slot.number !== null && selected === slot.number;
            return (
              <button
                key={slot.key}
                type="button"
                className={`pick pick-${slot.alliance} ${isSelected ? 'selected' : ''}`}
                disabled={disabled}
                aria-pressed={isSelected}
                onClick={() => slot.number !== null && setSelected(slot.number)}
              >
                <Hex tone={slot.alliance} size={54} className={slot.number !== null ? (String(slot.number).length >= 5 ? 'wide' : String(slot.number).length === 4 ? 'mid' : '') : ''}>
                  {slot.number ?? '—'}
                </Hex>
                <span className="pick-label">{slot.label}</span>
                {isSelected && (
                  <span className="pick-check" aria-hidden="true">
                    <Icon name="check" size={13} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-block btn-start">
          {existingEntry ? 'Edit this scout' : 'Start scouting'}
          <Icon name="next" size={20} />
        </button>
        {existingMatch && selected !== null && !existingEntry && (
          <p className="form-hint">This match already exists. Your scout will be added to it.</p>
        )}
        {existingEntry && <p className="form-hint">Team {selected} already has a scout for this match. You can update it.</p>}
      </form>

      {recentMatches.length > 0 && (
        <section className="recent">
          <div className="section-head">
            <h2>Recent matches</h2>
            <Link to="/matches" className="text-link">
              See all <Icon name="next" size={15} />
            </Link>
          </div>
          <div className="match-list">
            {recentMatches.map((m) => {
              const count = entries.filter((e) => e.match_id === m.id).length;
              return (
                <Link key={m.id} to={`/matches/${m.id}`} className="card match-card">
                  <div className="match-top">
                    <div>
                      <div className="match-title">{matchTitle(m)}</div>
                      <div className="match-meta">
                        {m.event_name.trim() || 'Unnamed event'} · {shortDate(m.created_at)}
                      </div>
                    </div>
                    <span className="match-count">{count}/4</span>
                  </div>
                  <div className="match-teams">
                    <TeamHex team={m.red_1} alliance="red" size={38} />
                    <TeamHex team={m.red_2} alliance="red" size={38} />
                    <span className="vs">vs</span>
                    <TeamHex team={m.blue_1} alliance="blue" size={38} />
                    <TeamHex team={m.blue_2} alliance="blue" size={38} />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {rankingsReady === 0 && matches.length === 0 && (
        <section className="empty-hint">
          <h3>How a scout works</h3>
          <ol className="hint-steps">
            <li>
              <span className="step-n">1</span> Add the two alliances and claim your team.
            </li>
            <li>
              <span className="step-n">2</span> Tap <strong>+</strong> for each POLLEN, NECTAR and HIVE TIP you see. Use AUTO, TELEOP and END sections.
            </li>
            <li>
              <span className="step-n">3</span> Save. The match shows up in Matches and the team moves up Rankings.
            </li>
          </ol>
          <p className="hint-note">
            No signal in the gym? Keep scouting. Hive Scout saves your scout on this phone and sends it when the signal returns.
          </p>
        </section>
      )}

      <footer className="page-foot">
        <span>
          Built for FTC team 28874 <strong>ThermoDynamics</strong> · BIOBUZZ presented by RTX
        </span>
        <span className="foot-time">Live data from the shared team database</span>
      </footer>
    </div>
  );
}
