import type { ReactNode } from 'react';
import { BottomNav, Header, InstallSheet, useInstallSheet } from './components/Chrome';
import { Icon } from './components/Icon';
import { Link, usePath } from './lib/router';
import { StoreProvider } from './lib/store';
import { Toaster } from './lib/toast';
import HomePage from './pages/Home';
import MatchDetailPage from './pages/MatchDetail';
import MatchesPage from './pages/Matches';
import RankingsPage from './pages/Rankings';
import ScoutPage from './pages/Scout';

function NotFound() {
  return (
    <div className="page">
      <div className="card state-card">
        <h2>Page not found</h2>
        <p>That page does not exist in Hive Scout.</p>
        <Link to="/" className="btn btn-primary">
          <Icon name="target" size={18} /> Go to scouting
        </Link>
      </div>
    </div>
  );
}

function Shell() {
  const path = usePath();
  const { open, openSheet, closeSheet } = useInstallSheet();
  const seg = path.split('/').filter(Boolean);
  const isScout = seg[0] === 'scout' && Boolean(seg[1]) && Boolean(seg[2]);

  let page: ReactNode;
  if (seg.length === 0) {
    page = <HomePage />;
  } else if (seg[0] === 'scout' && seg[1] && seg[2]) {
    const team = Number(seg[2]);
    page = Number.isInteger(team) && team > 0 ? <ScoutPage key={`${seg[1]}:${team}`} matchId={seg[1]} team={team} /> : <NotFound />;
  } else if (seg[0] === 'rankings' && seg.length === 1) {
    page = <RankingsPage />;
  } else if (seg[0] === 'matches' && seg.length === 1) {
    page = <MatchesPage />;
  } else if (seg[0] === 'matches' && seg[1] && seg.length === 2) {
    page = <MatchDetailPage key={seg[1]} matchId={seg[1]} />;
  } else {
    page = <NotFound />;
  }

  return (
    <div className="app">
      <div className="bg-comb" aria-hidden="true" />
      <Header onOpenInstall={openSheet} />
      <main className={isScout ? 'main main-scout' : 'main'}>{page}</main>
      {!isScout && <BottomNav />}
      <InstallSheet open={open} onClose={closeSheet} />
      <Toaster />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
