import { useState, type ReactNode } from 'react';
import { BottomNav, Header, InstallSheet, MenuSheet, useInstallSheet } from './components/Chrome';
import { Icon } from './components/Icon';
import { Link, usePath } from './lib/router';
import { StoreProvider, useStore } from './lib/store';
import { Toaster } from './lib/toast';
import HomePage from './pages/Home';
import MatchDetailPage from './pages/MatchDetail';
import MatchesPage from './pages/Matches';
import OnboardingPage, { JoinPage } from './pages/Onboarding';
import RankingsPage from './pages/Rankings';
import ScoutPage from './pages/Scout';
import SettingsPage from './pages/Settings';
import SyncPage from './pages/Sync';
import TeamPage from './pages/Team';

function NotFound() {
  return (
    <div className="page">
      <div className="panel state-card">
        <h2>Page not found</h2>
        <p>That page does not exist in FirstPick.</p>
        <Link to="/" className="btn btn-primary">
          <Icon name="target" size={18} /> Go to scouting
        </Link>
      </div>
    </div>
  );
}

function Shell() {
  const path = usePath();
  const { team } = useStore();
  const { open, openSheet, closeSheet } = useInstallSheet();
  const [menuOpen, setMenuOpen] = useState(false);
  const seg = path.split('/').filter(Boolean);
  const isJoin = seg[0] === 'join';
  const isScout = !isJoin && Boolean(team) && seg[0] === 'scout' && Boolean(seg[1]) && Boolean(seg[2]);

  let page: ReactNode;
  let hideNav = false;

  if (isJoin) {
    page = <JoinPage code={seg[1] ?? ''} />;
    hideNav = true;
  } else if (!team) {
    page = <OnboardingPage />;
    hideNav = true;
  } else if (seg.length === 0) {
    page = <HomePage />;
  } else if (seg[0] === 'scout' && seg[1] && seg[2]) {
    const teamNumber = Number(seg[2]);
    page = Number.isInteger(teamNumber) && teamNumber > 0 ? <ScoutPage key={`${seg[1]}:${teamNumber}`} matchId={seg[1]} team={teamNumber} /> : <NotFound />;
  } else if (seg[0] === 'rankings' && seg.length === 1) {
    page = <RankingsPage />;
  } else if (seg[0] === 'matches' && seg.length === 1) {
    page = <MatchesPage />;
  } else if (seg[0] === 'matches' && seg[1] && seg.length === 2) {
    page = <MatchDetailPage key={seg[1]} matchId={seg[1]} />;
  } else if (seg[0] === 'team' && seg.length === 1) {
    page = <TeamPage />;
  } else if (seg[0] === 'sync' && seg.length === 1) {
    page = <SyncPage />;
  } else if (seg[0] === 'settings' && seg.length === 1) {
    page = <SettingsPage />;
  } else if (seg[0] === 'welcome' && seg.length === 1) {
    page = <OnboardingPage />;
  } else {
    page = <NotFound />;
  }

  const mainClass = isScout ? 'main main-scout' : hideNav ? 'main main-nonav' : 'main';

  return (
    <div className="app">
      <div className="bg-dots" aria-hidden="true" />
      <Header onOpenMenu={() => setMenuOpen(true)} />
      <main className={mainClass}>{page}</main>
      {!isScout && !hideNav && <BottomNav />}
      <MenuSheet open={menuOpen} onClose={() => setMenuOpen(false)} onInstall={openSheet} />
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
