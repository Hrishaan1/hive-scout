import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon, BrandMark } from '../components/Icon';
import { navigate, Link } from '../lib/router';
import { cleanCode } from '../lib/format';
import { useStore } from '../lib/store';
import { toast } from '../lib/toast';

const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 5);

export function CreateTeamForm() {
  const { createNewTeam } = useStore();
  const [name, setName] = useState('');
  const [ftcNumber, setFtcNumber] = useState('28874');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanName = name.trim();
    if (!cleanName) return setError('Give your scout team a name, for example "ThermoDynamics Scouts".');
    const num = Number(ftcNumber);
    if (!ftcNumber || !Number.isInteger(num) || num < 1 || num > 99999) return setError('Enter your FTC team number, for example 28874.');
    setError('');
    setBusy(true);
    try {
      const row = await createNewTeam(cleanName, num);
      toast(`Team created · code ${row.join_code}`, 'ok');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the team. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel onboard-panel" onSubmit={submit} noValidate>
      <div className="panel-head onboard-head-red">
        <span className="panel-tag">NEW TEAM</span>
        <h2>Create a team</h2>
      </div>
      <div className="panel-body">
        <label className="field">
          <span className="field-label">Team name</span>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. ThermoDynamics Scouts" autoComplete="off" maxLength={40} required />
        </label>
        <label className="field">
          <span className="field-label">FTC team number</span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={ftcNumber}
            onChange={(e) => setFtcNumber(digitsOnly(e.target.value))}
            placeholder="28874"
            autoComplete="off"
            maxLength={5}
            required
          />
        </label>
        {error && (
          <p className="msg msg-error" role="alert">
            <Icon name="warning" size={17} /> {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating…' : 'Create team'}
          <Icon name="next" size={19} />
        </button>
        <p className="field-hint">You get a 6-character join code and a QR code to share with your scouts.</p>
      </div>
    </form>
  );
}

export function JoinTeamForm({ initialCode = '', autoFocus = false }: { initialCode?: string; autoFocus?: boolean }) {
  const { joinExistingTeam } = useStore();
  const [code, setCode] = useState(cleanCode(initialCode).slice(0, 6));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const clean = cleanCode(code);
    if (clean.length < 6) return setError('Join codes are 6 characters. Check the code and try again.');
    setError('');
    setBusy(true);
    try {
      const row = await joinExistingTeam(clean);
      if (!row) {
        setError(`No team found with code ${clean}. Check the code with your teammate and try again.`);
        return;
      }
      toast(`Joined ${row.name}`, 'ok');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join the team. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel onboard-panel" onSubmit={submit} noValidate>
      <div className="panel-head onboard-head-blue">
        <span className="panel-tag">HAVE A CODE?</span>
        <h2>Join a team</h2>
      </div>
      <div className="panel-body">
        <label className="field">
          <span className="field-label">6-character join code</span>
          <input
            ref={inputRef}
            type="text"
            className="code-input"
            value={code}
            onChange={(e) => setCode(cleanCode(e.target.value).slice(0, 6))}
            placeholder="ABC123"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            maxLength={6}
            required
          />
        </label>
        {error && (
          <p className="msg msg-error" role="alert">
            <Icon name="warning" size={17} /> {error}
          </p>
        )}
        <button type="submit" className="btn btn-blue btn-block" disabled={busy}>
          {busy ? 'Joining…' : 'Join team'}
          <Icon name="next" size={19} />
        </button>
        <p className="field-hint">Or scan your teammate's QR code with your phone camera. It opens FirstPick and joins you automatically.</p>
      </div>
    </form>
  );
}

export default function OnboardingPage() {
  return (
    <div className="page onboard">
      <section className="onboard-hero">
        <div className="onboard-mark">
          <BrandMark size={54} />
          <span>FIRSTPICK</span>
        </div>
        <h1 className="onboard-title">
          SCOUT THE MATCH.
          <br />
          <span className="hl-red">MAKE THE</span> <span className="hl-blue">FIRST PICK.</span>
        </h1>
        <p className="onboard-sub">
          BIOBUZZ scouting for FTC 28874 ThermoDynamics. Join your scout team once, then every match, scout and ranking stays in sync for everyone on that team.
        </p>
      </section>
      <CreateTeamForm />
      <div className="or-bar" aria-hidden="true">
        <span>OR</span>
      </div>
      <JoinTeamForm />
      <p className="onboard-foot">No accounts. No passwords. One short code keeps your team's data together.</p>
    </div>
  );
}

export function JoinPage({ code }: { code: string }) {
  const { team, joinExistingTeam } = useStore();
  const [status, setStatus] = useState<'joining' | 'notfound' | 'error' | 'same'>('joining');
  const [error, setError] = useState('');
  const clean = cleanCode(code).slice(0, 6);

  const attempt = async () => {
    if (clean.length !== 6) {
      setStatus('notfound');
      return;
    }
    setStatus('joining');
    try {
      const row = await joinExistingTeam(clean);
      if (row) {
        toast(`Joined ${row.name}`, 'ok');
        navigate('/', { replace: true });
      } else {
        setStatus('notfound');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the database. Check your signal and try again.');
      setStatus('error');
    }
  };

  useEffect(() => {
    if (team) {
      navigate('/', { replace: true });
      return;
    }
    void attempt();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="page onboard">
      <section className="onboard-hero">
        <div className="onboard-mark">
          <BrandMark size={54} />
          <span>FIRSTPICK</span>
        </div>
        <h1 className="onboard-title">
          JOIN A<br />
          <span className="hl-amber">SCOUT TEAM.</span>
        </h1>
      </section>

      {status === 'joining' && (
        <div className="panel">
          <div className="panel-head onboard-head-amber">
            <h2>Joining team {clean || '…'}</h2>
          </div>
          <div className="panel-body">
            <p className="msg msg-info">Checking the join code…</p>
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="panel">
          <div className="panel-head onboard-head-amber">
            <h2>Could not join</h2>
          </div>
          <div className="panel-body">
            <p className="msg msg-error" role="alert">
              <Icon name="warning" size={17} /> {error}
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => void attempt()}>
              Try again
            </button>
          </div>
        </div>
      )}

      {status === 'notfound' && (
        <>
          <p className="msg msg-error" role="alert">
            <Icon name="warning" size={17} /> {clean.length === 6 ? `No team found with code ${clean}.` : 'That join link is missing its code.'} Type the code again, or create a new team.
          </p>
          <JoinTeamForm initialCode={clean} autoFocus />
          <p className="onboard-foot">
            Need a new team instead? <Link to="/welcome" className="text-link">Create or join</Link>
          </p>
        </>
      )}
    </div>
  );
}
