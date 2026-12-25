import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Icon } from '../components/Icon';
import { Link, goBack, navigate } from '../lib/router';
import { initialsOf, shortDate } from '../lib/format';
import { useStore } from '../lib/store';
import { toast } from '../lib/toast';

export default function TeamPage() {
  const { squad, leaveSquad, entries } = useStore();
  const [qr, setQr] = useState('');
  const [qrError, setQrError] = useState(false);

  const joinLink = squad ? `${window.location.origin}/join/${squad.join_code}` : '';

  useEffect(() => {
    if (!joinLink) return;
    let live = true;
    QRCode.toDataURL(joinLink, {
      margin: 1,
      width: 520,
      errorCorrectionLevel: 'M',
      color: { dark: '#14120f', light: '#fff9ec' },
    })
      .then((url) => {
        if (live) setQr(url);
      })
      .catch(() => {
        if (live) setQrError(true);
      });
    return () => {
      live = false;
    };
  }, [joinLink]);

  if (!squad) {
    return (
      <div className="page team-page">
        <button type="button" className="back-btn" onClick={() => goBack('/')}>
          <Icon name="back" size={20} /> Back
        </button>
        <header className="page-head">
          <span className="kicker">SQUAD LABEL</span>
          <h1 className="page-title">NO SQUAD YET</h1>
          <p className="page-sub">
            You do not need a squad to scout or to see the event board. Create or join one if you want your scouts grouped under a squad name.
          </p>
        </header>
        <div className="panel state-card">
          <h2>Scouting solo right now</h2>
          <p>Everything you scout already goes to the shared event board for everyone at the event.</p>
          <Link to="/welcome" className="btn btn-primary">
            <Icon name="team" size={18} /> Create or join a squad
          </Link>
        </div>
      </div>
    );
  }

  const myCount = entries.filter((e) => e.squad_id === squad.id).length;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinLink);
      toast('Squad link copied', 'ok');
    } catch {
      toast('Could not copy. Long-press the link to copy it.', 'warn');
    }
  };

  const share = async () => {
    if (!navigator.share) {
      void copyLink();
      return;
    }
    try {
      await navigator.share({
        title: 'Join my FirstPick squad',
        text: `Join ${squad.name} on FirstPick. Code: ${squad.join_code}`,
        url: joinLink,
      });
    } catch {
      /* user closed the share sheet */
    }
  };

  const leave = () => {
    const ok = window.confirm('Leave this squad on this phone? You can keep scouting and your scouts stay on the shared event board. Type the code again to come back.');
    if (!ok) return;
    leaveSquad();
    toast('Left the squad', 'info');
    navigate('/welcome', { replace: true });
  };

  return (
    <div className="page team-page">
      <button type="button" className="back-btn" onClick={() => goBack('/')}>
        <Icon name="back" size={20} /> Back
      </button>

      <header className="page-head">
        <span className="kicker">SQUAD LABEL</span>
        <h1 className="page-title">YOUR SQUAD</h1>
        <p className="page-sub">
          A squad gathers your teammates and labels your scouts. It does not lock your data away: every scout at the event still shares one board, one rankings table and one match list.
        </p>
      </header>

      <section className="panel panel-hard">
        <div className="panel-head head-amber">
          <span className="panel-tag">SQUAD CODE</span>
          <span className="panel-tag panel-tag-right">READ IT OUT LOUD</span>
        </div>
        <div className="panel-body code-body">
          <div className="code-big" aria-label={`Squad code ${squad.join_code.split('').join(' ')}`}>
            {squad.join_code.split('').map((ch, i) => (
              <span key={i} className="code-char">
                {ch}
              </span>
            ))}
          </div>
          <div className="qr-frame">
            {qr ? (
              <img src={qr} alt={`QR code to join ${squad.name} with code ${squad.join_code}`} width={230} height={230} />
            ) : (
              <div className="qr-placeholder">{qrError ? 'QR failed to draw. Use the code or link.' : 'Drawing QR…'}</div>
            )}
          </div>
          <p className="code-fine">
            <strong>Scan with a phone camera</strong> to join at <span className="mono">{joinLink.replace(/^https?:\/\//, '')}</span>
          </p>
          <div className="btn-row">
            <button type="button" className="btn btn-primary" onClick={() => void share()}>
              <Icon name="share" size={18} /> Share link
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => void copyLink()}>
              <Icon name="copy" size={18} /> Copy link
            </button>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <span className="panel-tag">SQUAD CARD</span>
        </div>
        <div className="panel-body">
          <div className="team-card-row">
            <div>
              <div className="field-label">Squad name</div>
              <div className="team-card-name">{squad.name}</div>
            </div>
            <div className="team-card-num">
              <div className="field-label">FTC team</div>
              <div className="team-card-ftc">{squad.ftc_number ? `#${squad.ftc_number}` : '—'}</div>
            </div>
          </div>
          <div className="kv-row">
            <span>Created</span>
            <strong>{squad.created_at ? shortDate(squad.created_at) : 'today'}</strong>
          </div>
          <div className="kv-row">
            <span>Your scouts with this label on this phone</span>
            <strong>
              {myCount} scout{myCount === 1 ? '' : 's'}
            </strong>
          </div>
          <div className="kv-row">
            <span>Your badge</span>
            <strong className="mono">{initialsOf(squad.name)} · {squad.name}</strong>
          </div>
          <div className="btn-row">
            <Link to="/sync" className="btn btn-ghost">
              <Icon name="calendar" size={18} /> Sync event
            </Link>
            <button type="button" className="btn btn-ghost btn-danger" onClick={leave}>
              <Icon name="switch" size={18} /> Leave squad
            </button>
          </div>
        </div>
      </section>

      <p className="detail-note">Squad codes only label scouts in FirstPick. Readings, rankings and matches for an event are visible to every scout at that event, with or without a squad.</p>
    </div>
  );
}
