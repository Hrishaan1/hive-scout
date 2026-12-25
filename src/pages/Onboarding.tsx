import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon, BrandMark } from '../components/Icon';
import { navigate, Link } from '../lib/router';
import { cleanCode } from '../lib/format';
import { useStore } from '../lib/store';
import { toast } from '../lib/toast';

const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 5);

export function CreateSquadForm() {
  const { createNewSquad } = useStore();
  const [name, setName] = useState('');
  const [ftcNumber, setFtcNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanName = name.trim();
    if (!cleanName) return setError('Give your squad a name, for example "ThermoDynamics Scouts".');
    setError('');
    setBusy(true);
    try {
      const row = await createNewSquad(cleanName, ftcNumber);
      toast(`Squad created · code ${row.join_code}`, 'ok');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the squad. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel onboard-panel" onSubmit={submit} noValidate>
      <div className="panel-head onboard-head-red">
        <span className="panel-tag">NEW SQUAD</span>
        <h2>Create a squad</h2>
      </div>
      <div className="panel-body">
        <label className="field">
          <span className="field-label">Squad name</span>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. ThermoDynamics Scouts" autoComplete="off" maxLength={40} required />
        </label>
        <label className="field">
          <span className="field-label">FTC team number (optional)</span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={ftcNumber}
            onChange={(e) => setFtcNumber(digitsOnly(e.target.value))}
            placeholder="28874"
            autoComplete="off"
            maxLength={5}
          />
        </label>
        {error && (
          <p className="msg msg-error" role="alert">
            <Icon name="warning" size={17} /> {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating…' : 'Create squad'}
          <Icon name="next" size={19} />
        </button>
        <p className="field-hint">You get a 6-character code and a QR code to share with your squadmates. Your scouts go to the shared event board either way.</p>
      </div>
    </form>
  );
}

export function JoinSquadForm({ initialCode = '', autoFocus = false }: { initialCode?: string; autoFocus?: boolean }) {
  const { joinExistingSquad } = useStore();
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
      const row = await joinExistingSquad(clean);
      if (!row) {
        setError(`No squad found with code ${clean}. Check the code with your squadmate and try again.`);
        return;
      }
      toast(`Joined ${row.name}`, 'ok');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join the squad. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel onboard-panel" onSubmit={submit} noValidate>
      <div className="panel-head onboard-head-blue">
        <span className="panel-tag">HAVE A CODE?</span>
        <h2>Join a squad</h2>
      </div>
      <div className="panel-body">
        <label className="field">
          <span className="field-label">6-character squad code</span>
          <input
            ref={inputRef}
            type="text"
            className="code-input"
            value={code}
            onChange={(e) => setCode(cleanCode(e.target.value).slice(0, 6))}
            placeholder="ABC234"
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
          {busy ? 'Joining…' : 'Join squad'}
          <Icon name="next" size={19} />
        </button>
        <p className="field-hint">Or scan your squadmate's QR code with your phone camera. It opens FirstPick and joins you automatically.</p>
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
          ONE BOARD.
          <br />
          <span className="hl-red">EVERY</span> <span className="hl-blue">SCOUT.</span>
        </h1>
        <p className="onboard-sub">
          Shared BIOBUZZ scouting for the whole event. Every scout at the event adds to the same rankings and match browser. A squad is just a label that shows who you scout with.
        </p>
      </section>

      <Link to="/" className="btn btn-primary btn-block onboard-browse">
        <Icon name="podium" size={20} /> Browse the event board first
        <Icon name="next" size={19} />
      </Link>
      <p className="field-hint onboard-browse-hint">No squad needed to look around. Join or create one whenever you want.</p>

      <div className="or-bar" aria-hidden="true">
        <span>OR ADD A SQUAD LABEL</span>
      </div>
      <CreateSquadForm />
      <div className="or-bar" aria-hidden="true">
        <span>OR</span>
      </div>
      <JoinSquadForm />
      <p className="onboard-foot">No accounts. No passwords. One shared event board, and a squad code if you want your crew grouped together.</p>
    </div>
  );
}

export function JoinPage({ code }: { code: string }) {
  const { joinExistingSquad } = useStore();
  const [status, setStatus] = useState<'joining' | 'notfound' | 'error'>('joining');
  const [error, setError] = useState('');
  const clean = cleanCode(code).slice(0, 6);

  const attempt = async () => {
    if (clean.length !== 6) {
      setStatus('notfound');
      return;
    }
    setStatus('joining');
    try {
      const row = await joinExistingSquad(clean);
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
          <span className="hl-amber">SQUAD.</span>
        </h1>
      </section>

      {status === 'joining' && (
        <div className="panel">
          <div className="panel-head onboard-head-amber">
            <h2>Joining squad {clean || '…'}</h2>
          </div>
          <div className="panel-body">
            <p className="msg msg-info">Checking the squad code…</p>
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
            <Icon name="warning" size={17} /> {clean.length === 6 ? `No squad found with code ${clean}.` : 'That join link is missing its code.'} Type the code again, or browse the event board without a squad.
          </p>
          <JoinSquadForm initialCode={clean} autoFocus />
          <p className="onboard-foot">
            <Link to="/" className="text-link">Browse the event board</Link> or <Link to="/welcome" className="text-link">create a new squad</Link>.
          </p>
        </>
      )}
    </div>
  );
}
