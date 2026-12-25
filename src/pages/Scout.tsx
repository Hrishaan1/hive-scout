import { useEffect, useRef, useState } from 'react';
import { Hex, TeamHex } from '../components/Hex';
import { Icon } from '../components/Icon';
import { navigate, Link, goBack } from '../lib/router';
import { allianceFor, entryFor, matchTitle, teamNickname } from '../lib/format';
import { blankDraft, POINTS, scoreEntry } from '../lib/scoring';
import { useStore } from '../lib/store';
import type { EntryRow } from '../lib/db';
import { toast } from '../lib/toast';

const NAME_KEY = 'hive_scout_name_v1';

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
  const { matches, entries, ready, saveEntry } = useStore();
  const match = matches.find((m) => m.id === matchId);
  const existing = match ? entryFor(entries, matchId, team) : undefined;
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
      let savedName = '';
      try {
        savedName = localStorage.getItem(NAME_KEY) ?? '';
      } catch {
        /* ignore */
      }
      setDraft({ ...blankDraft(), scout_name: savedName });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, existing, draft]);

  if (!match) {
    if (!ready) {
      return (
        <div className="page">
          <div className="card state-card">
            <h2>Loading match…</h2>
          </div>
        </div>
      );
    }
    return (
      <div className="page">
        <div className="card state-card">
          <Hex tone="soft" size={56}>
            ?
          </Hex>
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
        <div className="card state-card">
          <h2>Team {team} is not in {matchTitle(match)}</h2>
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
        <div className="card state-card">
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
      team_number: team,
      alliance,
      scout_name: draft.scout_name.trim().slice(0, 24),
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
    try {
      if (row.scout_name) localStorage.setItem(NAME_KEY, row.scout_name);
    } catch {
      /* ignore */
    }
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

      <div className="scout-hero">
        <div className="scout-team">
          <TeamHex team={team} alliance={alliance} size={64} />
          <div className="scout-team-text">
            <div className="scout-team-num">Team {team}</div>
            <div className="scout-team-sub">
              {nickname ?? `${alliance === 'red' ? 'Red' : 'Blue'} alliance`}
              {editing ? ' · editing saved scout' : ''}
            </div>
          </div>
        </div>
        <div className="scout-score">
          <span className="score-num">{score.total}</span>
          <span className="score-unit">pts</span>
        </div>
      </div>

      <div className="score-strip" aria-live="polite">
        <span>
          AUTO <strong>{score.auto}</strong>
        </span>
        <span>
          TELEOP <strong>{score.teleop}</strong>
        </span>
        <span>
          END <strong>{score.end}</strong>
        </span>
        {score.penaltyPoints > 0 && (
          <span className="strip-foul">
            FOULS <strong>+{score.penaltyPoints} opp</strong>
          </span>
        )}
      </div>

      <section className="card phase phase-auto" aria-labelledby="auto-title">
        <div className="phase-head">
          <span className="phase-dot" aria-hidden="true" />
          <h2 id="auto-title">Auto · first 30 s</h2>
        </div>
        <div className="toggle-stack">
          <Toggle label="LEAVE" hint={`Robot moved off the start line · +${POINTS.leave} pts`} checked={draft.auto_leave} onChange={(v) => set('auto_leave', v)} />
          <Toggle label="PARK" hint={`Robot parked at the end of AUTO · +${POINTS.park} pts`} checked={draft.auto_park} onChange={(v) => set('auto_park', v)} />
        </div>
        <Counter label="Pollen scored" hint={`+${POINTS.element} pts each`} value={draft.auto_pollen} onChange={(v) => set('auto_pollen', v)} />
        <Counter label="Nectar scored" hint={`+${POINTS.element} pts each`} value={draft.auto_nectar} onChange={(v) => set('auto_nectar', v)} />
        <Counter label="Hive tips" hint={`+${POINTS.hiveTip} pts each`} value={draft.auto_hive_tips} onChange={(v) => set('auto_hive_tips', v)} />
      </section>

      <section className="card phase phase-teleop" aria-labelledby="teleop-title">
        <div className="phase-head">
          <span className="phase-dot" aria-hidden="true" />
          <h2 id="teleop-title">Teleop · 2 min</h2>
        </div>
        <Toggle label="PARK" hint={`Robot parked at the end of the match · +${POINTS.park} pts`} checked={draft.tele_park} onChange={(v) => set('tele_park', v)} />
        <Counter label="Pollen scored" hint={`+${POINTS.element} pts each`} value={draft.tele_pollen} onChange={(v) => set('tele_pollen', v)} />
        <Counter label="Nectar scored" hint={`+${POINTS.element} pts each`} value={draft.tele_nectar} onChange={(v) => set('tele_nectar', v)} />
        <Counter label="Hive tips" hint={`+${POINTS.hiveTip} pts each · total tips ${score.hiveTips}`} value={draft.tele_hive_tips} onChange={(v) => set('tele_hive_tips', v)} />
      </section>

      <section className="card phase phase-end" aria-labelledby="end-title">
        <div className="phase-head">
          <span className="phase-dot" aria-hidden="true" />
          <h2 id="end-title">Flowers · last 60 s</h2>
        </div>
        <Counter label="Flowers filled" hint={`Bottom NECTAR bonus · +${POINTS.flowerFilled} pts each`} value={draft.flowers_filled} onChange={(v) => set('flowers_filled', v)} />
        <Counter label="Elements in flowers" hint={`POLLEN or NECTAR in owned flowers · +${POINTS.flowerElement} pts each`} value={draft.flower_elements} onChange={(v) => set('flower_elements', v)} />
      </section>

      <section className="card phase phase-fouls" aria-labelledby="fouls-title">
        <div className="phase-head">
          <span className="phase-dot" aria-hidden="true" />
          <h2 id="fouls-title">Penalties</h2>
        </div>
        <Counter label="Minor fouls" hint={`+${POINTS.minorFoul} pts to the other alliance each`} value={draft.minor_fouls} onChange={(v) => set('minor_fouls', v)} />
        <Counter label="Major fouls" hint={`+${POINTS.majorFoul} pts to the other alliance each`} value={draft.major_fouls} onChange={(v) => set('major_fouls', v)} />
      </section>

      <section className="card phase phase-notes" aria-labelledby="notes-title">
        <div className="phase-head">
          <span className="phase-dot" aria-hidden="true" />
          <h2 id="notes-title">Notes</h2>
        </div>
        <label className="field">
          <span className="field-label">Scout name</span>
          <input type="text" value={draft.scout_name} onChange={(e) => set('scout_name', e.target.value)} placeholder="Your name" maxLength={24} autoComplete="off" />
        </label>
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
      </section>

      <div className="save-bar">
        <button type="button" className="btn btn-primary btn-save" onClick={handleSave}>
          <span>{editing ? 'Update scout' : 'Save scout'}</span>
          <span className="save-pts">{score.total} pts</span>
        </button>
      </div>
    </div>
  );
}
