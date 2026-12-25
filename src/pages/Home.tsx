import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { TeamTag, BlockTag } from '../components/TeamTag';
import { Icon } from '../components/Icon';
import { Link, navigate } from '../lib/router';
import { entryFor, matchTitle, parseTeam, shortDate } from '../lib/format';
import { readScoutName, writeScoutName } from '../lib/settings';
import { useStore } from '../lib/store';
import type { MatchRow } from '../lib/db';
import { toast } from '../lib/toast';

const EVENT_KEY = 'firstpick_event_v1';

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
  const { team, matches, entries, pending, events, saveMatch } = useStore();
  const [name, setName] = useState(() => readScoutName());
  const [eventName, setEventName] = useState(() => readStored(EVENT_KEY));
  const [matchNumber, setMatchNumber] = useState('');
  const [red1, setRed1] = useState('');
  const [red2, setRed2] = useState('');
  const [blue1, setBlue1] = useState('');
  const [blue2, setBlue2] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [scheduleEventId, setScheduleEventId] = useState('');
  const [schedulePick, setSchedulePick] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  const scheduleEvent = useMemo(
    () => events.find((e) => e.id === scheduleEventId) ?? events[0],
    [events, scheduleEventId]
  );

  useEffect(() => {
    if (events.length === 0) {
      setScheduleEventId('');
      setSchedulePick('');
    } else if (!events.some((e) => e.id === scheduleEventId)) {
      setScheduleEventId(events[0].id);
      setSchedulePick('');
    }
  }, [events, scheduleEventId]);

  const applyScheduleMatch = (label: string) => {
    setSchedulePick(label);
    if (!scheduleEvent || !label) return;
    const m = scheduleEvent.matches.find((x) => x.label === label);
    if (!m) return;
    setEventName(scheduleEvent.event_name);
    setMatchNumber(m.label);
    setRed1(String(m.red_1));
    setRed2(String(m.red_2));
    setBlue1(String(m.blue_1));
    setBlue2(String(m.blue_2));
    setSelected(null);
    setError('');
    toast(`${m.label} filled from the ${scheduleEvent.event_code} schedule`, 'info');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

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

  const eventsNames = useMemo(() => {
    const set = new Set<string>();
    for (const m of matches) if (m.event_name.trim()) set.add(m.event_name.trim());
    if (scheduleEvent?.event_name) set.add(scheduleEvent.event_name);
    return [...set].slice(0, 8);
  }, [matches, scheduleEvent]);

  const teamCount = useMemo(() => new Set(entries.map((e) => e.team_number)).size, [entries]);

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
    if (!team) return;
    if (!matchNumber.trim()) return setError('Add the match number (for example Q12 or 42).');
    if (!allFilled) return setError('Fill in all four team numbers.');
    if (hasDuplicates) return setError('Each of the four teams must be different. A team cannot be on both alliances.');
    if (selected === null) return setError('Pick the team you are scouting.');
    setError('');

    const cleanName = name.trim().slice(0, 24);
    const cleanEvent = eventName.trim().slice(0, 60);
    writeScoutName(cleanName);
    writeStored(EVENT_KEY, cleanEvent);

    let matchId: string;
    if (existingMatch) {
      matchId = existingMatch.id;
    } else {
      const row: MatchRow = {
        id: crypto.randomUUID(),
        team_id: team.id,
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

  if (!team) return null;

  return (
    <div className="page home">
      <Link to="/team" className="team-strip" aria-label={`Your team ${team.name}, join code ${team.join_code}. Open team and join code.`}>
        <div className="team-strip-left">
          <span className="team-strip-kicker">SCOUT TEAM</span>
          <strong>{team.name}</strong>
          <span className="team-strip-sub">FTC #{team.ftc_number}</span>
        </div>
        <div className="team-strip-code">
          <span className="team-strip-kicker">CODE</span>
          <strong>{team.join_code}</strong>
        </div>
        <Icon name="qr" size={20} />
      </Link>

      <section className="hero">
        <span className="kicker kicker-amber">BIOBUZZ · 2026–27 · PRESENTED BY RTX</span>
        <h1 className="hero-title">
          CALL YOUR
          <br />
          <span className="hl-red">FIRST</span> <span className="hl-blue">PICK.</span>
        </h1>
        <p className="hero-sub">
          One-thumb scouting for every robot in the gym. POLLEN, NECTAR, HIVE TIPS and FLOWERS go straight to your team's board.
        </p>
      </section>

      <section className="stat-row" aria-label="Season at a glance">
        <div className="stat">
          <span className="stat-num">{teamCount}</span>
          <span className="stat-label">Robots scouted</span>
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

      {scheduleEvent && scheduleEvent.matches.length > 0 && (
        <section className="panel schedule-panel" aria-label="Synced event schedule">
          <div className="panel-head head-ink">
            <span className="panel-tag">EVENT SCHEDULE</span>
            <span className="panel-tag panel-tag-right">{scheduleEvent.event_code} · {scheduleEvent.season}</span>
          </div>
          <div className="panel-body">
            <div className="schedule-event-name">{scheduleEvent.event_name}</div>
            {events.length > 1 && (
              <label className="field">
                <span className="field-label">Event</span>
                <select
                  value={scheduleEvent.id}
                  onChange={(e) => {
                    setScheduleEventId(e.target.value);
                    setSchedulePick('');
                  }}
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.event_code} · {ev.event_name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="field">
              <span className="field-label">Pick a match to auto-fill</span>
              <select value={schedulePick} onChange={(e) => applyScheduleMatch(e.target.value)}>
                <option value="">Choose a match… ({scheduleEvent.matches.length} synced)</option>
                {scheduleEvent.matches.map((m) => (
                  <option key={`${m.label}-${m.scheduled_start}`} value={m.label}>
                    {m.label} — {m.red_1} / {m.red_2} vs {m.blue_1} / {m.blue_2}
                  </option>
                ))}
              </select>
            </label>
            <p className="field-hint field-hint-left">Picking a match fills the form below. You can still edit any field by hand.</p>
          </div>
        </section>
      )}

      <form ref={formRef} className="panel setup-panel" onSubmit={onSubmit} noValidate>
        <div className="panel-head head-amber">
          <span className="panel-tag">1 · MATCH</span>
          <span className="panel-tag panel-tag-right">{scheduleEvent ? 'AUTO OR MANUAL' : 'MANUAL ENTRY'}</span>
        </div>
        <div className="panel-body">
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
                {eventsNames.map((ev) => (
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
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" autoComplete="off" maxLength={24} />
            </label>
          </div>

          <div className="team-fields">
            <div className="field-label row-label">
              <span className="swatch swatch-red" aria-hidden="true" /> Red alliance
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
              <span className="swatch swatch-blue" aria-hidden="true" /> Blue alliance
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
        </div>

        <div className="panel-head head-ink">
          <span className="panel-tag">2 · WHO ARE YOU SCOUTING?</span>
        </div>
        <div className="panel-body">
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
                  <TeamTag team={slot.number ?? 0} tone={slot.number !== null ? slot.alliance : 'paper'} size={56} className={slot.number !== null ? '' : 'tag-empty'} />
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
            <p className="msg msg-error" role="alert">
              <Icon name="warning" size={17} /> {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary btn-block btn-start">
            {existingEntry ? 'EDIT THIS SCOUT' : 'START SCOUTING'}
            <Icon name="next" size={20} />
          </button>
          {existingMatch && selected !== null && !existingEntry && <p className="field-hint">This match already exists. Your scout will be added to it.</p>}
          {existingEntry && <p className="field-hint">Team {selected} already has a scout for this match. You can update it.</p>}
        </div>
      </form>

      {recentMatches.length > 0 && (
        <section className="recent">
          <div className="section-head">
            <h2 className="section-title">RECENT MATCHES</h2>
            <Link to="/matches" className="text-link">
              See all <Icon name="next" size={15} />
            </Link>
          </div>
          <div className="match-list">
            {recentMatches.map((m) => {
              const count = entries.filter((e) => e.match_id === m.id).length;
              return (
                <Link key={m.id} to={`/matches/${m.id}`} className="match-card">
                  <BlockTag tone="ink" size="md">
                    {matchTitle(m)}
                  </BlockTag>
                  <div className="match-card-main">
                    <div className="match-meta">
                      {m.event_name.trim() || 'Unnamed event'} · {shortDate(m.created_at)}
                    </div>
                    <div className="match-teams">
                      <TeamTag team={m.red_1} tone="red" size={34} />
                      <TeamTag team={m.red_2} tone="red" size={34} />
                      <span className="vs">V</span>
                      <TeamTag team={m.blue_1} tone="blue" size={34} />
                      <TeamTag team={m.blue_2} tone="blue" size={34} />
                    </div>
                  </div>
                  <div className="match-card-right">
                    <span className="stamp">{count}/4</span>
                    <Icon name="next" size={18} />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {matches.length === 0 && (
        <section className="panel how-panel">
          <div className="panel-head">
            <span className="panel-tag">HOW A SCOUT WORKS</span>
          </div>
          <div className="panel-body">
            <ol className="num-steps">
              <li>
                <span className="step-n">1</span> Sync your event or type the match and four teams, then claim your robot.
              </li>
              <li>
                <span className="step-n">2</span> Tap <strong>+</strong> for each POLLEN, NECTAR, HIVE TIP and FLOWER you see across AUTO, TELEOP and FLOWERS.
              </li>
              <li>
                <span className="step-n">3</span> Save. The match shows in Matches and the robot moves up Rankings for your team.
              </li>
            </ol>
            <p className="field-hint field-hint-left">No signal in the gym? Keep scouting. FirstPick saves your scout on this phone and sends it when the signal returns.</p>
          </div>
        </section>
      )}

      <footer className="page-foot">
        <span>
          FirstPick · Built for FTC team 28874 <strong>ThermoDynamics</strong> · BIOBUZZ presented by RTX
        </span>
        <span className="foot-time">Live data from your team's shared board</span>
      </footer>
    </div>
  );
}
