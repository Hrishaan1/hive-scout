import { useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { goBack } from '../lib/router';
import { readCreds, writeCreds } from '../lib/settings';
import { toast } from '../lib/toast';

export default function SettingsPage() {
  const initial = readCreds();
  const [username, setUsername] = useState(initial?.username ?? '');
  const [token, setToken] = useState(initial?.token ?? '');
  const [showToken, setShowToken] = useState(false);
  const [hasSaved, setHasSaved] = useState(Boolean(initial));
  const [error, setError] = useState('');

  const save = (e: FormEvent) => {
    e.preventDefault();
    const u = username.trim();
    const t = token.trim();
    if (!u || !t) return setError('Enter both the API username and the API token.');
    setError('');
    writeCreds({ username: u, token: t });
    setHasSaved(true);
    toast('FTC API credentials saved on this phone', 'ok');
  };

  const clear = () => {
    writeCreds(null);
    setUsername('');
    setToken('');
    setHasSaved(false);
    setError('');
    toast('FTC API credentials removed from this phone', 'info');
  };

  return (
    <div className="page">
      <button type="button" className="back-btn" onClick={() => goBack('/sync')}>
        <Icon name="back" size={20} /> Back
      </button>

      <header className="page-head">
        <span className="kicker">FTC EVENTS API</span>
        <h1 className="page-title">API SETTINGS</h1>
        <p className="page-sub">
          FirstPick reads the official FTC match schedule with your own FTC Events API username and token. They stay on this phone and are never saved to the team database.
        </p>
      </header>

      <div className={`msg ${hasSaved ? 'msg-ok' : 'msg-warn'}`} role="status">
        <Icon name={hasSaved ? 'check' : 'warning'} size={18} />
        {hasSaved ? (
          <span>
            Credentials saved on this phone for <strong>{initial?.username ?? username}</strong>. Sync an event from the menu.
          </span>
        ) : (
          <span>No credentials on this phone yet. You need an FTC API account before syncing an event.</span>
        )}
      </div>

      <form className="panel" onSubmit={save} noValidate>
        <div className="panel-head">
          <span className="panel-tag">CREDENTIALS</span>
          <span className="panel-tag panel-tag-right">DEVICE ONLY</span>
        </div>
        <div className="panel-body">
          <label className="field">
            <span className="field-label">API username</span>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username from ftc-events.firstinspires.org"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={80}
            />
          </label>
          <label className="field">
            <span className="field-label">API token</span>
            <div className="token-row">
              <input
                type={showToken ? 'text' : 'password'}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Token from your API profile"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={200}
              />
              <button type="button" className="btn btn-ghost btn-square" onClick={() => setShowToken((v) => !v)} aria-label={showToken ? 'Hide token' : 'Show token'}>
                {showToken ? 'HIDE' : 'SHOW'}
              </button>
            </div>
          </label>
          {error && (
            <p className="msg msg-error" role="alert">
              <Icon name="warning" size={18} /> {error}
            </p>
          )}
          <div className="btn-row">
            <button type="submit" className="btn btn-primary">
              <Icon name="check" size={18} /> Save on this phone
            </button>
            {hasSaved && (
              <button type="button" className="btn btn-ghost btn-danger" onClick={clear}>
                Remove
              </button>
            )}
          </div>
        </div>
      </form>

      <section className="panel">
        <div className="panel-head">
          <span className="panel-tag">HOW TO GET CREDENTIALS</span>
        </div>
        <div className="panel-body">
          <ol className="num-steps">
            <li>
              <span className="step-n">1</span> Register for a free FTC Events API account at{' '}
              <a className="text-link" href="https://ftc-events.firstinspires.org/services/API/register" target="_blank" rel="noreferrer">
                ftc-events.firstinspires.org/services/API/register
              </a>
              .
            </li>
            <li>
              <span className="step-n">2</span> Open your API profile. Copy the <strong>username</strong> and create or copy the <strong>token</strong>.
            </li>
            <li>
              <span className="step-n">3</span> Paste both above and tap <strong>Save on this phone</strong>.
            </li>
            <li>
              <span className="step-n">4</span> Open <strong>Sync event</strong> and pull your event schedule. Teammates then see the synced schedule without needing credentials.
            </li>
          </ol>
          <p className="field-hint">FirstPick sends these as HTTP Basic auth to ftc-api.firstinspires.org only. It does not store or share them anywhere else.</p>
        </div>
      </section>
    </div>
  );
}
