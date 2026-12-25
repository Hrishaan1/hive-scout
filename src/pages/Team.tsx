import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Icon } from '../components/Icon';
import { Link, goBack, navigate } from '../lib/router';
import { shortDate } from '../lib/format';
import { useStore } from '../lib/store';
import { toast } from '../lib/toast';

export default function TeamPage() {
  const { team, leaveTeam, events, matches } = useStore();
  const [qr, setQr] = useState('');
  const [qrError, setQrError] = useState(false);

  const joinLink = team ? `${window.location.origin}/join/${team.join_code}` : '';

  useEffect(() => {
    if (!joinLink) return;
    let live = true;
    QRCode.toDataURL(joinLink, {
      margin: 1,
      width: 520,
      errorCorrectionLevel: 'M',
      color: { dark: '#14120fff', light: '#fff9ecff' },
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

  if (!team) return null;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinLink);
      toast('Join link copied', 'ok');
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
        title: 'Join my FirstPick scout team',
        text: `Join ${team.name} on FirstPick. Code: ${team.join_code}`,
        url: joinLink,
      });
    } catch {
      /* user closed the share sheet */
    }
  };

  const switchTeam = () => {
    const ok = window.confirm('Leave this team on this phone? Scouts still waiting to sync for this team stay on this phone until you turn sync back on.');
    if (!ok) return;
    leaveTeam();
    navigate('/welcome', { replace: true });
  };

  return (
    <div className="page team-page">
      <button type="button" className="back-btn" onClick={() => goBack('/')}>
        <Icon name="back" size={20} /> Back
      </button>

      <header className="page-head">
        <span className="kicker">TEAM SYNC</span>
        <h1 className="page-title">YOUR TEAM</h1>
        <p className="page-sub">Share this code or QR with your scouts. Everyone who joins sees the same matches, scouts and rankings.</p>
      </header>

      <section className="panel panel-hard">
        <div className="panel-head head-amber">
          <span className="panel-tag">JOIN CODE</span>
          <span className="panel-tag panel-tag-right">READ IT OUT LOUD</span>
        </div>
        <div className="panel-body code-body">
          <div className="code-big" aria-label={`Join code ${team.join_code.split('').join(' ')}`}>
            {team.join_code.split('').map((ch, i) => (
              <span key={i} className="code-char">
                {ch}
              </span>
            ))}
          </div>
          <div className="qr-frame">
            {qr ? (
              <img src={qr} alt={`QR code to join ${team.name} with code ${team.join_code}`} width={230} height={230} />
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
          <span className="panel-tag">TEAM CARD</span>
        </div>
        <div className="panel-body">
          <div className="team-card-row">
            <div>
              <div className="field-label">Team name</div>
              <div className="team-card-name">{team.name}</div>
            </div>
            <div className="team-card-num">
              <div className="field-label">FTC team</div>
              <div className="team-card-ftc">#{team.ftc_number}</div>
            </div>
          </div>
          <div className="kv-row">
            <span>Created</span>
            <strong>{team.created_at ? shortDate(team.created_at) : 'today'}</strong>
          </div>
          <div className="kv-row">
            <span>On this phone</span>
            <strong>
              {matches.length} match{matches.length === 1 ? '' : 'es'} · {events.length} synced event{events.length === 1 ? '' : 's'}
            </strong>
          </div>
          <div className="btn-row">
            <Link to="/sync" className="btn btn-ghost">
              <Icon name="calendar" size={18} /> Sync event
            </Link>
            <button type="button" className="btn btn-ghost btn-danger" onClick={switchTeam}>
              <Icon name="switch" size={18} /> Switch team
            </button>
          </div>
        </div>
      </section>

      <p className="detail-note">Only people with this code or link can open your team in FirstPick. Keep it inside the team.</p>
    </div>
  );
}
