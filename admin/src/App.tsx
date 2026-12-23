import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router-dom';

import { auth, call, errorText } from './firebase';
import { CoachPage } from './pages/CoachPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { SupportPage } from './pages/SupportPage';
import { TeamPage } from './pages/TeamPage';
import type { Me } from './types';

type Gate =
  | { state: 'loading' }
  | { state: 'out'; message?: string }
  | { state: 'in'; user: User; me: Me };

/**
 * Who gets in: a Firebase login that is also in the `admins` list (added by hand in Firebase).
 * Anyone else is signed out right away with "No access". There is no sign-up.
 */
export function App() {
  const [gate, setGate] = useState<Gate>({ state: 'loading' });

  useEffect(
    () =>
      onAuthStateChanged(auth, async (user) => {
        if (!user) {
          setGate((g) => (g.state === 'out' ? g : { state: 'out' }));
          return;
        }
        setGate({ state: 'loading' });
        try {
          const me = await call<Me>('adminMe');
          setGate({ state: 'in', user, me });
        } catch (error) {
          await signOut(auth);
          setGate({ state: 'out', message: errorText(error) });
        }
      }),
    [],
  );

  if (gate.state === 'loading') return <p className="center muted">Loading…</p>;
  if (gate.state === 'out') return <LoginPage message={gate.message} />;

  const { me } = gate;
  return (
    <div className="shell">
      <header className="top">
        <div className="brand">
          <img src="/logo.png" alt="" width={32} height={32} />
          <span>MonthFin Admin</span>
        </div>
        <nav className="tabs" aria-label="Pages">
          <NavLink to="/" end>
            Overview
          </NavLink>
          <NavLink to="/coach">Coach</NavLink>
          <NavLink to="/support">Support</NavLink>
          <NavLink to="/team">Team</NavLink>
        </nav>
        <div className="who">
          <span className="muted">
            {me.email} · {me.role === 'owner' ? 'Owner' : 'Support'}
          </span>
          <button type="button" className="link" onClick={() => signOut(auth)}>
            Log out
          </button>
        </div>
      </header>
      <main className="page">
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/coach" element={<CoachPage />} />
          <Route path="/support" element={<SupportPage role={me.role} />} />
          <Route path="/team" element={<TeamPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
