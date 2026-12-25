import { useEffect, useMemo, useRef, useState } from 'react';
import { TeamTag, BlockTag } from '../components/TeamTag';
import { Icon } from '../components/Icon';
import { navigate, Link, goBack } from '../lib/router';
import { allianceFor, entryFor, matchTitle, teamNickname } from '../lib/format';
import { blankDraft, POINTS, scoreEntry } from '../lib/scoring';
import { getScoutId, readScoutName, writeScoutName } from '../lib/settings';
import { useStore } from '../lib/store';
import type { EntryRow } from '../lib/db';
import { toast } from '../lib/toast';

type Draft = ReturnType<typeof blankDraft>;

interface CounterProps {
  label: string;
  hint: string;
  value: number;
  onChange: (value: number) => void;
}
function Counter({ label, hint, value, onChange }: CounterProps) {
  return (
    <div className="counter">
      <div className="counter-label">
        <strong>{label}</strong>
        <small>{hint}</small>
      </div>
      <div className="counter-ctl">
        <button type="button" className="step" onClick={() => onChange(Math.max(0, value - 1))} disabled={value <= 0} aria-label={`Remove one ${label}`}>
          −
        </button>
        <span className="count" aria-label={`${label}: ${value}`}>
          {value}
        </span>
        <button type="button" className="step plus" onClick={() => onChange(value + 1)} aria-label={`Add one ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}

interface ToggleProps {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}
function Toggle({ label, hint, checked, onChange }: ToggleProps) {
  return (
    <button type="button" className={`toggle ${checked ? 'on' : ''}`} aria-pressed={checked} onClick={() => onChange(!checked)}>
      <span className="toggle-label">
        <strong>{label}</strong>
        <small>{hint}</small>
      </span>
      <span className="toggle-box" aria-hidden="true">
        {checked && <Icon name="check" size={18} />}
      </span>
    </button>
  );
}

export default function ScoutPage({ matchId, team }: { matchId: string; team: number }) {
  const { squad, matches, entries, ready, saveEntry } = useStore();
  const scoutId = useMemo(() => getScoutId(), []);
  const match = matches.find((m) => m.id === matchId);
  const existing = match ? entryFor(entries, matchId, team, scoutId) : undefined;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [existingId, setExistingId] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const initRef = useRef(false);

  useEffect(() => {
    if (initRef.current || draft !== null) return;
    if (!match) return;
    initRef.current = true;
    if (existing) {
      setDraft({
        auto_leave: existing.auto_leave,
        auto_park: existing.auto_park,
        auto_pollen: existing.auto_pollen,
        auto_nectar: existing.auto_nectar,
        auto_hive_tips: existing.auto_hive_tips,
        tele_park: existing.tele_park,
        tele_pollen: existing.tele_pollen,
        tele_nectar: existing.tele_nectar,
        tele_hive_tips: existing.tele_hive_tips,
        flowers_filled: existing.flowers_filled,
        flower_elements: existing.flower_elements,
        minor_fouls: existing.minor_fouls,
        major_fouls: existing.major_fouls,
        scout_name: existing.scout_name,
        notes: existing.notes,
      });
      setExistingId(existing.id);
      setCreatedAt(existing.created_at);
      setEditing(true);
    } else {
      setDraft({ ...blankDraft(), scout_name: readScoutName() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, existing, draft]);

  if (!match) {
    if (!ready) {
      return (
        <div className="page">
          <div className="panel state-card">
            <h2>Loading match…</h2>
          </div>
        </div>
      );
    }
    return (
      <div className="page">
        <div className="panel state-card">
          <BlockTag tone="ink" size="lg">
            ?
          </BlockTag>
          <h2>Match not found</h2>
          <p>This match is not saved on this phone yet. Go back and set up the match, or open it from Matches once you are online.</p>
          <Link to="/" className="btn btn-primary">
            Set up a match
          </Link>
        </div>
      </div>
    );
  }

  const alliance = allianceFor(match, team);
  if (alliance === null) {
    return (
      <div className="page">
        <div className="panel state-card">
          <h2>
            Team {team} is not in {matchTitle(match)}
          </h2>
          <p>Go back and pick one of the four teams in this match.</p>
          <Link to={`/matches/${match.id}`} className="btn btn-primary">
            Open {matchTitle(match)}
          </Link>
        </div>
      </div>
    );
  }

  if (draft === null) {
    return (
      <div className="page">
        <div className="panel state-card">
          <h2>Loading scout…</h2>
        </div>
      </div>
    );
  }

  const score = scoreEntry(draft);
  const nickname = teamNickname(team);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));

  const handleSave = () => {
    const now = new Date().toISOString();
    const row: EntryRow = {
      id: existingId ?? crypto.randomUUID(),
      match_id: match.id,
      event_code: match.event_code,
      event_name: match.event_name,
      team_number: team,
      alliance,
      scout_id: scoutId,
      scout_name: draft.scout_name.trim().slice(0, 24),
      squad_id: squad?.id ?? null,
      squad_name: squad?.name ?? '',
      auto_leave: draft.auto_leave,
      auto_park: draft.auto_park,
      auto_pollen: draft.auto_pollen,
      auto_nectar: draft.auto_nectar,
      auto_hive_tips: draft.auto_hive_tips,
      tele_park: draft.tele_park,
      tele_pollen: draft.tele_pollen,
      tele_nectar: draft.tele_nectar,
      tele_hive_tips: draft.tele_hive_tips,
      flowers_filled: draft.flowers_filled,
      flower_elements: draft.flower_elements,
      minor_fouls: draft.minor_fouls,
      major_fouls: draft.major_fouls,
      notes: draft.notes.trim().slice(0, 600),
      created_at: createdAt ?? now,
      updated_at: now,
    };
    if (row.scout_name) writeScoutName(row.scout_name);
    saveEntry(row);
    navigate(`/matches/${match.id}`, { replace: true });
    toast(navigator.onLine ? `Scout saved · ${score.total} pts` : `Saved on this phone · will sync when online`, navigator.onLine ? 'ok' : 'warn');
  };

  return (
    <div className="page scout-page">
      <div className="scout-nav">
        <button type="button" className="back-btn" onClick={() => goBack(`/matches/${matchId}`)}>
          <Icon name="back" size={20} /> Back
        </button>
        <span className="scout-chip">
          {matchTitle(match)}
          {match.event_name.trim() ? ` · ${match.event_name.trim()}` : ''}
        </span>
      </div>

      <div className={`scout-hero scout-hero-${alliance}`}>
        <div className="scout-team">
          <TeamTag team={team} tone={alliance} size={66} />
          <div className="scout-team-text">
            <div className="scout-kicker">{alliance} alliance</div>
            <div className="scout-team-num">TEAM {team}</div>
            <div className="scout-team-sub">
              {nickname ?? 'BIOBUZZ robot'}
              {editing ? ' · editing saved scout' : ''}
            </div>
          </div>
        </div>
        <div className="scout-score">
          <span className="score-num">{score.total}</span>
          <span className="score-unit">PTS</span>
        </div>
      </div>

      <div className="score-strip" aria-live="polite">
        <span className="strip-auto">
          <em>AUTO</em>
          <strong>{score.auto}</strong>
        </span>
        <span className="strip-teleop">
          <em>TELEOP</em>
          <strong>{score.teleop}</strong>
        </span>
        <span className="strip-end">
          <em>END</em>
          <strong>{score.end}</strong>
        </span>
        {score.penaltyPoints > 0 && (
          <span className="strip-foul">
            <em>FOULS</em>
            <strong>+{score.penaltyPoints} OPP</strong>
          </span>
        )}
      </div>

      <section className="panel phase phase-auto" aria-labelledby="auto-title">
        <div className="panel-head">
          <span className="panel-index">01</span>
          <h2 id="auto-title">AUTO · FIRST 30 S</h2>
        </div>
        <div className="phase-body">
          <div className="toggle-stack">
            <Toggle label="LEAVE" hint={`Robot moved off the start line · +${POINTS.leave} pts`} checked={draft.auto_leave} onChange={(v) => set('auto_leave', v)} />
            <Toggle label="PARK" hint={`Robot parked at the end of AUTO · +${POINTS.park} pts`} checked={draft.auto_park} onChange={(v) => set('auto_park', v)} />
          </div>
          <Counter label="Pollen scored" hint={`+${POINTS.element} pts each`} value={draft.auto_pollen} onChange={(v) => set('auto_pollen', v)} />
          <Counter label="Nectar scored" hint={`+${POINTS.element} pts each`} value={draft.auto_nectar} onChange={(v) => set('auto_nectar', v)} />
          <Counter label="Hive tips" hint={`+${POINTS.hiveTip} pts each`} value={draft.auto_hive_tips} onChange={(v) => set('auto_hive_tips', v)} />
        </div>
      </section>

      <section className="panel phase phase-teleop" aria-labelledby="teleop-title">
        <div className="panel-head">
          <span className="panel-index">02</span>
          <h2 id="teleop-title">TELEOP · 2 MIN</h2>
        </div>
        <div className="phase-body">
          <Toggle label="PARK" hint={`Robot parked at the end of the match · +${POINTS.park} pts`} checked={draft.tele_park} onChange={(v) => set('tele_park', v)} />
          <Counter label="Pollen scored" hint={`+${POINTS.element} pts each`} value={draft.tele_pollen} onChange={(v) => set('tele_pollen', v)} />
          <Counter label="Nectar scored" hint={`+${POINTS.element} pts each`} value={draft.tele_nectar} onChange={(v) => set('tele_nectar', v)} />
          <Counter label="Hive tips" hint={`+${POINTS.hiveTip} pts each · total tips ${score.hiveTips}`} value={draft.tele_hive_tips} onChange={(v) => set('tele_hive_tips', v)} />
        </div>
      </section>

      <section className="panel phase phase-end" aria-labelledby="end-title">
        <div className="panel-head">
          <span className="panel-index">03</span>
          <h2 id="end-title">FLOWERS · LAST 60 S</h2>
        </div>
        <div className="phase-body">
          <Counter label="Flowers filled" hint={`Bottom NECTAR bonus · +${POINTS.flowerFilled} pts each`} value={draft.flowers_filled} onChange={(v) => set('flowers_filled', v)} />
          <Counter label="Elements in flowers" hint={`POLLEN or NECTAR in owned flowers · +${POINTS.flowerElement} pts each`} value={draft.flower_elements} onChange={(v) => set('flower_elements', v)} />
        </div>
      </section>

      <section className="panel phase phase-fouls" aria-labelledby="fouls-title">
        <div className="panel-head">
          <span className="panel-index">04</span>
          <h2 id="fouls-title">PENALTIES</h2>
        </div>
        <div className="phase-body">
          <Counter label="Minor fouls" hint={`+${POINTS.minorFoul} pts to the other alliance each`} value={draft.minor_fouls} onChange={(v) => set('minor_fouls', v)} />
          <Counter label="Major fouls" hint={`+${POINTS.majorFoul} pts to the other alliance each`} value={draft.major_fouls} onChange={(v) => set('major_fouls', v)} />
        </div>
      </section>

      <section className="panel phase phase-notes" aria-labelledby="notes-title">
        <div className="panel-head">
          <span className="panel-index">05</span>
          <h2 id="notes-title">NOTES</h2>
        </div>
        <div className="phase-body">
          <label className="field">
            <span className="field-label">Scout name</span>
            <input type="text" value={draft.scout_name} onChange={(e) => set('scout_name', e.target.value)} placeholder="Your name" maxLength={24} autoComplete="off" />
          </label>
          <p className="field-hint field-hint-left">
            {squad ? `Squad label: ${squad.name}. Your scout joins the shared event board for everyone.` : 'No squad yet. Your scout still joins the shared event board for everyone.'}
          </p>
          <label className="field notes-field">
            <span className="field-label">What should the drive team know?</span>
            <textarea
              value={draft.notes}
              onChange={(e) => set('notes', e.target.value)}
              placeholder="e.g. Fast cycler, tips hive early, strong defender, intake jammed late…"
              maxLength={600}
              rows={3}
            />
          </label>
        </div>
      </section>

      <div className="save-bar">
        <button type="button" className="btn btn-primary btn-save" onClick={handleSave}>
          <span>{editing ? 'UPDATE SCOUT' : 'SAVE SCOUT'}</span>
          <span className="save-pts">{score.total} PTS</span>
        </button>
      </div>
    </div>
  );
}
