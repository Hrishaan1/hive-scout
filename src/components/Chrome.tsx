import { useEffect, useState } from 'react';
import { Link, navigate, usePath } from '../lib/router';
import { useStore } from '../lib/store';
import { useInstall } from '../lib/install';
import { toast } from '../lib/toast';
import { BrandMark, Icon } from './Icon';

export function Header({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { team, online, syncing, pending, syncError, syncNow } = useStore();

  let state: 'live' | 'syncing' | 'queued' | 'offline' | 'error';
  let label: string;
  if (!online) {
    state = 'offline';
    label = pending > 0 ? `Offline · ${pending} saved` : 'Offline';
  } else if (syncing) {
    state = 'syncing';
    label = 'Syncing';
  } else if (pending > 0) {
    state = 'queued';
    label = `${pending} waiting`;
  } else if (syncError) {
    state = 'error';
    label = 'Retry';
  } else {
    state = 'live';
    label = 'Live';
  }

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link to="/" className="brand" aria-label="FirstPick home">
          <BrandMark size={38} />
          <span className="brand-text">
            <span className="brand-name">FIRSTPICK</span>
            <span className="brand-sub">FTC 28874 · THERMODYNAMICS</span>
          </span>
        </Link>
        <div className="topbar-actions">
          {team && (
            <button
              type="button"
              className="status-pill"
              data-state={state}
              onClick={syncNow}
              aria-label={`Sync status: ${label}. Tap to refresh.`}
            >
              <span className="status-dot" aria-hidden="true" />
              <span>{label}</span>
            </button>
          )}
          {team && (
            <button type="button" className="menu-btn" onClick={onOpenMenu} aria-label="Open menu">
              <Icon name="menu" size={22} />
            </button>
          )}
        </div>
      </div>
      <div className="topbar-stripe" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </header>
  );
}

export function BottomNav() {
  const path = usePath();
  const items: { to: string; label: string; icon: 'target' | 'podium' | 'list'; active: boolean }[] = [
    { to: '/', label: 'Scout', icon: 'target', active: path === '/' || path.startsWith('/scout') },
    { to: '/rankings', label: 'Rankings', icon: 'podium', active: path.startsWith('/rankings') },
    { to: '/matches', label: 'Matches', icon: 'list', active: path.startsWith('/matches') },
  ];
  return (
    <nav className="bottom-nav" aria-label="Main">
      <div className="bottom-nav-inner">
        {items.map((item) => (
          <Link key={item.to} to={item.to} className={`nav-item ${item.active ? 'active' : ''}`} aria-current={item.active ? 'page' : undefined}>
            <span className="nav-ico">
              <Icon name={item.icon} size={21} />
            </span>
            <span>{item.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function MenuSheet({ open, onClose, onInstall }: { open: boolean; onClose: () => void; onInstall: () => void }) {
  const { team, pending, online } = useStore();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const go = (to: string) => {
    onClose();
    navigate(to);
  };

  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="menu-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="menu-title">Menu</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close menu">
            <Icon name="close" size={20} />
          </button>
        </div>
        {team && (
          <div className="menu-team">
            <div>
              <div className="menu-team-label">Scout team</div>
              <div className="menu-team-name">{team.name}</div>
            </div>
            <div className="menu-team-code">
              <span className="menu-team-label">Code</span>
              <strong>{team.join_code}</strong>
            </div>
          </div>
        )}
        <div className="menu-list">
          <button type="button" className="menu-row" onClick={() => go('/team')}>
            <Icon name="qr" size={22} />
            <span>
              <strong>Team &amp; join code</strong>
              <small>Show the code and QR for teammates</small>
            </span>
            <Icon name="next" size={18} />
          </button>
          <button type="button" className="menu-row" onClick={() => go('/sync')}>
            <Icon name="calendar" size={22} />
            <span>
              <strong>Sync event</strong>
              <small>Pull the FTC match schedule for your team</small>
            </span>
            <Icon name="next" size={18} />
          </button>
          <button type="button" className="menu-row" onClick={() => go('/settings')}>
            <Icon name="settings" size={22} />
            <span>
              <strong>FTC API settings</strong>
              <small>Username and token, stored on this phone</small>
            </span>
            <Icon name="next" size={18} />
          </button>
          <button
            type="button"
            className="menu-row"
            onClick={() => {
              onClose();
              onInstall();
            }}
          >
            <Icon name="download" size={22} />
            <span>
              <strong>Install FirstPick</strong>
              <small>Add it to your home screen</small>
            </span>
            <Icon name="next" size={18} />
          </button>
        </div>
        <div className="menu-foot">
          <span>{online ? 'Online' : 'Offline'}</span>
          <span>·</span>
          <span>{pending > 0 ? `${pending} waiting to sync` : 'All scouts synced'}</span>
        </div>
      </div>
    </div>
  );
}

export function InstallSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { canPrompt, installed, apple, promptInstall } = useInstall();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleInstall = async () => {
    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      toast('Installing FirstPick', 'ok');
      onClose();
    } else if (outcome === 'unavailable') {
      toast('Use your browser menu to install', 'info');
    }
  };

  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="install-title">Install FirstPick</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" size={20} />
          </button>
        </div>
        {installed ? (
          <p className="sheet-text">FirstPick is installed on this device. Open it from your home screen for fullscreen scouting.</p>
        ) : (
          <>
            <p className="sheet-text">
              Add FirstPick to your home screen. It opens fullscreen and works without signal. Scouts you save offline sync when you are back online.
            </p>
            {canPrompt && (
              <button type="button" className="btn btn-primary btn-block" onClick={() => void handleInstall()}>
                <Icon name="download" size={20} /> Install on this phone
              </button>
            )}
            <ol className="install-steps">
              {apple ? (
                <>
                  <li>
                    <span className="step-n">1</span> Open this page in <strong>Safari</strong>.
                  </li>
                  <li>
                    <span className="step-n">2</span> Tap the <strong>Share</strong> button (square with an arrow).
                  </li>
                  <li>
                    <span className="step-n">3</span> Scroll and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <span className="step-n">1</span> Open the browser menu (<strong>⋮</strong>) or the install icon in the address bar.
                  </li>
                  <li>
                    <span className="step-n">2</span> Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </li>
                  <li>
                    <span className="step-n">3</span> Confirm <strong>Install</strong>. FirstPick appears with the red-and-blue scorebug icon.
                  </li>
                </>
              )}
            </ol>
          </>
        )}
      </div>
    </div>
  );
}

export function useInstallSheet() {
  const [open, setOpen] = useState(false);
  return { open, openSheet: () => setOpen(true), closeSheet: () => setOpen(false) };
}
