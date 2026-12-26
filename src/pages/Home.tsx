import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { TeamTag, BlockTag } from '../components/TeamTag';
import { Icon } from '../components/Icon';
import { Link, navigate } from '../lib/router';
import { entryFor, matchTitle, parseTeam, shortDate } from '../lib/format';
import { canRemoveEvent, entryEventKey, eventKey, eventNameOf, listEvents, matchEventKey, readMyEventKeys, rememberMyEvent } from '../lib/events';
import { getScoutId, readScoutName, writeScoutName } from '../lib/settings';
import { useStore } from '../lib/store';
import type { MatchRow } from '../lib/db';
import { toast } from '../lib/toast';

const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 5);

export default function HomePage() {
  const { squad, matches, entries, pending, events, saveMatch, removeEvent, currentEventKey, setCurrentEventKey } = useStore();
  const scoutId = useMemo(() => getScoutId(), []);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [name, setName] = useState(() => readScoutName());
  const [eventName, setEventName] = useState('');
  const [matchNumber, setMatchNumber] = useState('');
  const [red1, setRed1] = useState('');
  const [red2, setRed2] = useState('');
  const [blue1, setBlue1] = useState('');
  const [blue2, setBlue2] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [schedulePick, setSchedulePick] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  const eventList = useMemo(() => listEvents(events, matches), [events, matches]);
  const activeEvent = eventList.find((e) => e.key === currentEventKey) ?? null;
  const scheduleEvent = activeEvent?.synced ?? null;

  // Pick a sensible current event once events exist, or when the stored one went away.
  useEffect(() => {
    if (eventList.length === 0) return;
    if (!eventList.some((e) => e.key === currentEventKey)) setCurrentEventKey(eventList[0].key);
  }, [eventList, currentEventKey, setCurrentEventKey]);

  // The form's event name follows the current event when it changes.
  useEffect(() => {
    setEventName(activeEvent ? activeEvent.name : '');
    setSchedulePick('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEvent?.key]);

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

  const eventEntries = useMemo(
    () => (activeEvent ? entries.filter((e) => entryEventKey(e) === activeEvent.key) : []),
    [entries, activeEvent]
  );
  const eventMatches = useMemo(
    () => (activeEvent ? matches.filter((m) => matchEventKey(m) === activeEvent.key) : []),
    [matches, activeEvent]
  );
  const robotCount = useMemo(() => new Set(eventEntries.map((e) => e.team_number)).size, [eventEntries]);

  // Matches created while the event name still matches the current synced event carry its code.
  const cleanEvent = eventName.trim();
  const codeForMatch =
    activeEvent && activeEvent.code && cleanEvent.toLowerCase() === activeEvent.name.trim().toLowerCase() ? activeEvent.code : '';
  const formEventKey = eventKey(codeForMatch, cleanEvent);

  const existingMatch = useMemo(() => {
    const mn = matchNumber.trim().toLowerCase();
    if (!mn || !allFilled || hasDuplicates) return undefined;
    return matches.find(
      (m) =>
        m.match_number.trim().toLowerCase() === mn &&
        matchEventKey(m) === formEventKey &&
        m.red_1 === numbers[0] &&
        m.red_2 === numbers[1] &&
        m.blue_1 === numbers[2] &&
        m.blue_2 === numbers[3]
    );
  }, [matches, formEventKey, matchNumber, allFilled, hasDuplicates, numbers]);

  const existingEntry = existingMatch && selected ? entryFor(entries, existingMatch.id, selected, scoutId) : undefined;
  const removableEvent = activeEvent !== null && canRemoveEvent(activeEvent, matches, scoutId, readMyEventKeys());
  const recentMatches = eventMatches.slice(0, 3);
  const eventNamesForList = useMemo(() => [...new Set(eventList.map((e) => e.name))].slice(0, 20), [eventList]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!matchNumber.trim()) return setError('Add the match number (for example Q12 or 42).');
    if (!allFilled) return setError('Fill in all four team numbers.');
    if (hasDuplicates) return setError('Each of the four teams must be different. A team cannot be on both alliances.');
    if (selected === null) return setError('Pick the team you are scouting.');
    setError('');

    const cleanName = name.trim().slice(0, 24);
    writeScoutName(cleanName);

    let matchId: string;
    if (existingMatch) {
      matchId = existingMatch.id;
    } else {
      const isNewEvent = !eventList.some((e) => e.key === formEventKey);
      const row: MatchRow = {
        id: crypto.randomUUID(),
        event_code: codeForMatch,
        event_name: cleanEvent.slice(0, 60),
        match_number: matchNumber.trim().slice(0, 12),
        red_1: numbers[0] as number,
        red_2: numbers[1] as number,
        blue_1: numbers[2] as number,
        blue_2: numbers[3] as number,
        created_by: cleanName,
        created_by_id: scoutId,
        created_at: new Date().toISOString(),
      };
      saveMatch(row);
      if (isNewEvent) rememberMyEvent(formEventKey);
      matchId = row.id;
      toast(navigator.onLine ? 'Match created' : 'Match saved on this phone — will sync when online', navigator.onLine ? 'ok' : 'warn');
    }
    if (formEventKey !== currentEventKey) setCurrentEventKey(formEventKey);
    navigate(`/scout/${matchId}/${selected}`);
  };

  const removeActiveEvent = async () => {
    if (!activeEvent || removeBusy) return;
    const label = eventNameOf(activeEvent);
    const ok = window.confirm(
      `Remove "${label}"? This removes the event and the matches you added for it from the shared event board. Other scouts' data stays.`
    );
    if (!ok) return;
    setRemoveBusy(true);
    try {
      const gone = await removeEvent(activeEvent);
      if (gone) toast('Event removed', 'ok');
      else toast('Your data was removed. Other scouts still have data for this event.', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not remove the event. Try again.', 'warn');
    } finally {
      setRemoveBusy(false);
    }
  };

  return (
    <div className="page home">
      {squad ? (
        <Link to="/team" className="team-strip" aria-label={`Your squad ${squad.name}, code ${squad.join_code}. Open squad and join code.`}>
          <div className="team-strip-left">
            <span className="team-strip-kicker">YOUR SQUAD</span>
            <strong>{squad.name}</strong>
            <span className="team-strip-sub">{squad.ftc_number ? `FTC #${squad.ftc_number}` : 'Squad label'}</span>
          </div>
          <div className="team-strip-code">
            <span className="team-strip-kicker">CODE</span>
            <strong>{squad.join_code}</strong>
          </div>
          <Icon name="qr" size={20} />
        </Link>
      ) : (
        <Link to="/welcome" className="team-strip team-strip-solo" aria-label="Scouting solo. Join or create a squad.">
          <div className="team-strip-left">
            <span className="team-strip-kicker">SCOUTING SOLO</span>
            <strong>Join or create a squad</strong>
            <span className="team-strip-sub">Optional label · the event board is already open</span>
          </div>
          <Icon name="next" size={20} />
        </Link>
      )}

      <section className="hero">
        <span className="kicker kicker-amber">BIOBUZZ · 2026–27 · PRESENTED BY RTX</span>
        <h1 className="hero-title">
          CALL YOUR
          <br />
          <span className="hl-red">FIRST</span> <span className="hl-blue">PICK.</span>
        </h1>
        <p className="hero-sub">
          One-thumb scouting for every robot in the gym. POLLEN, NECTAR, HIVE TIPS and FLOWERS go straight to the shared event board, for every scout at the event.
        </p>
      </section>

      <section className="stat-row" aria-label="Event at a glance">
        <div className="stat">
          <span className="stat-num">{robotCount}</span>
          <span className="stat-label">Robots scouted</span>
        </div>
        <div className="stat">
          <span className="stat-num">{eventMatches.length}</span>
          <span className="stat-label">Matches</span>
        </div>
        <div className={`stat ${pending > 0 ? 'stat-warn' : ''}`}>
          <span className="stat-num">{pending}</span>
          <span className="stat-label">Waiting to sync</span>
        </div>
      </section>

      {eventList.length > 0 ? (
        <section className="panel schedule-panel" aria-label="Current event">
          <div className="panel-head head-ink">
            <span className="panel-tag">{scheduleEvent ? 'EVENT SCHEDULE' : 'EVENT'}</span>
            <span className="panel-tag panel-tag-right">
              {activeEvent?.code ? `${activeEvent.code} · ${activeEvent.season ?? ''}` : 'MANUAL EVENT'}
            </span>
          </div>
          <div className="panel-body">
            <div className="schedule-event-name">{activeEvent ? eventNameOf(activeEvent) : 'Pick an event'}</div>
            <label className="field">
              <span className="field-label">Event</span>
              <select
                value={activeEvent?.key ?? ''}
                onChange={(e) => {
                  setCurrentEventKey(e.target.value);
                  setSchedulePick('');
                }}
              >
                {eventList.map((ev) => (
                  <option key={ev.key} value={ev.key}>
                    {ev.name}
                    {ev.code ? ` · ${ev.code}` : ''}
                    {ev.season ? ` · ${ev.season}` : ''}
                  </option>
                ))}
              </select>
            </label>
            {removableEvent && (
              <button
                type="button"
                className="btn btn-small btn-ghost btn-danger"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => void removeActiveEvent()}
                disabled={removeBusy}
                aria-label={`Remove ${eventNameOf(activeEvent)}`}
              >
                <Icon name="trash" size={16} /> {removeBusy ? 'Removing…' : 'Remove event'}
              </button>
            )}
            {scheduleEvent && scheduleEvent.matches.length > 0 ? (
              <>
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
              </>
            ) : (
              <>
                <p className="msg msg-info">No synced schedule for this event. Type the match and the four teams below, or sync it from the FTC API.</p>
                <Link to="/sync" className="btn btn-ghost btn-block">
                  <Icon name="calendar" size={18} /> Sync event schedule
                </Link>
              </>
            )}
          </div>
        </section>
      ) : (
        <section className="panel schedule-panel" aria-label="No event yet">
          <div className="panel-head head-ink">
            <span className="panel-tag">NO EVENT YET</span>
            <span className="panel-tag panel-tag-right">START HERE</span>
          </div>
          <div className="panel-body">
            <p className="msg msg-info">Sync an FTC event to get the official match schedule and team list, or add a match by hand below.</p>
            <Link to="/sync" className="btn btn-ghost btn-block">
              <Icon name="calendar" size={18} /> Sync an FTC event
            </Link>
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
                {eventNamesForList.map((ev) => (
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
          {existingMatch && selected !== null && !existingEntry && <p className="field-hint">This match already exists on the event board. Your scout is added next to the others.</p>}
          {existingEntry && <p className="field-hint">You already have a scout for team {selected} in this match. You can update it.</p>}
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
              const count = new Set(entries.filter((e) => e.match_id === m.id).map((e) => e.team_number)).size;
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

      {eventMatches.length === 0 && (
        <section className="panel how-panel">
          <div className="panel-head">
            <span className="panel-tag">HOW A SCOUT WORKS</span>
          </div>
          <div className="panel-body">
            <ol className="num-steps">
              <li>
                <span className="step-n">1</span> Sync the event or type the match and four teams, then claim your robot.
              </li>
              <li>
                <span className="step-n">2</span> Tap <strong>+</strong> for each POLLEN, NECTAR, HIVE TIP and FLOWER you see across AUTO, TELEOP and FLOWERS.
              </li>
              <li>
                <span className="step-n">3</span> Save. Your scout joins the shared event board, next to every other scout at the event.
              </li>
            </ol>
            <p className="field-hint field-hint-left">No signal in the gym? Keep scouting. FirstPick saves your scout on this phone and sends it when the signal returns.</p>
          </div>
        </section>
      )}

      <footer className="page-foot">
        <span>
          FirstPick · BIOBUZZ presented by RTX
        </span>
        <span className="foot-time">Live data from the shared event board</span>
      </footer>
    </div>
  );
}
