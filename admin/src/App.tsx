import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';

import { Icon, type IconName } from './components/icons';
import { Avatar, ThemeSwitch } from './components/parts';
import { auth, call, errorText } from './firebase';
import { CoachPage } from './pages/CoachPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { SupportPage } from './pages/SupportPage';
import { TeamPage } from './pages/TeamPage';
import type { Me } from './types';

type Gate =
  { state: 'loading' } | { state: 'out'; message?: string } | { state: 'in'; user: User; me: Me };

const PAGES: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Overview', icon: 'dashboard' },
  { to: '/coach', label: 'Coach', icon: 'coach' },
  { to: '/support', label: 'Support', icon: 'support' },
  { to: '/team', label: 'Team', icon: 'users' },
];

const COLLAPSED_KEY = 'monthfin-admin.sidebar-collapsed';
const PHONE_QUERY = '(max-width: 899px)';

/** True on narrow screens, where the side menu becomes a drawer. */
function usePhone() {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE_QUERY);
    const change = () => setPhone(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return phone;
}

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

  if (gate.state === 'loading') {
    return (
      <div className="splash" aria-busy="true">
        <img src="/logo.png" alt="MonthFin" width={64} height={64} />
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }
  if (gate.state === 'out') return <LoginPage message={gate.message} />;
  return <Shell me={gate.me} />;
}

/** The side menu (open, folded to icons, or a drawer on phones) and the page. */
function Shell({ me }: { me: Me }) {
  const phone = usePhone();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === '1');
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
  }, [collapsed]);

  // A drawer closes when a page is picked, and isn't left open when the screen gets wide.
  useEffect(() => setDrawer(false), [location.pathname, phone]);

  // Ctrl+B or ⌘B opens and closes the menu; Escape closes the drawer.
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        if (phone) setDrawer((d) => !d);
        else setCollapsed((c) => !c);
      } else if (event.key === 'Escape') {
        setDrawer(false);
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [phone]);

  const folded = collapsed && !phone;
  const hidden = phone && !drawer;
  const role = me.role === 'owner' ? 'Owner' : 'Support';

  return (
    <div className={`shell${folded ? ' folded' : ''}${drawer ? ' drawer-open' : ''}`}>
      <aside className="sidebar" id="sidebar" aria-label="Menu" inert={hidden}>
        <div className="side-head">
          <img src="/logo.png" alt="" width={36} height={36} />
          <span className="side-title side-label">
            MonthFin <small>Admin</small>
          </span>
          {phone ? (
            <button
              type="button"
              className="icon-btn side-toggle"
              aria-label="Close menu"
              onClick={() => setDrawer(false)}
            >
              <Icon name="x" />
            </button>
          ) : (
            <button
              type="button"
              className="icon-btn side-toggle"
              aria-label={folded ? 'Open menu' : 'Close menu'}
              aria-expanded={!folded}
              aria-controls="sidebar"
              title={`${folded ? 'Open' : 'Close'} menu (Ctrl+B)`}
              onClick={() => setCollapsed((c) => !c)}
            >
              <Icon name={folded ? 'panelOpen' : 'panelClose'} />
            </button>
          )}
        </div>

        <nav className="side-nav" aria-label="Pages">
          <span className="side-section side-label">Dashboard</span>
          {PAGES.map((page) => (
            <NavLink
              key={page.to}
              to={page.to}
              end={page.to === '/'}
              className="side-item"
              data-tip={page.label}
              aria-label={folded ? page.label : undefined}
            >
              <Icon name={page.icon} />
              <span className="side-label">{page.label}</span>
            </NavLink>
          ))}
          <span className="side-section side-label">Coming later</span>
          <span className="side-item soon" data-tip="Subscriptions (after RevenueCat)">
            <Icon name="card" />
            <span className="side-label">
              Subscriptions <em>Soon</em>
            </span>
          </span>
        </nav>

        <div className="side-foot">
          <div className="me" data-tip={`${me.email} · ${role}`}>
            <Avatar email={me.email} size={36} />
            <span className="me-text side-label">
              <strong title={me.email}>{me.email}</strong>
              <span>{role}</span>
            </span>
          </div>
          <ThemeSwitch folded={folded} />
          <button
            type="button"
            className="side-item"
            data-tip="Log out"
            aria-label={folded ? 'Log out' : undefined}
            onClick={() => signOut(auth)}
          >
            <Icon name="logOut" />
            <span className="side-label">Log out</span>
          </button>
        </div>
      </aside>

      <div
        className="backdrop"
        aria-hidden="true"
        onClick={() => setDrawer(false)}
        hidden={!drawer}
      />

      <div className="main">
        {phone ? (
          <header className="phone-bar">
            <button
              type="button"
              className="icon-btn"
              aria-label="Open menu"
              aria-expanded={drawer}
              aria-controls="sidebar"
              onClick={() => setDrawer(true)}
            >
              <Icon name="menu" />
            </button>
            <img src="/logo.png" alt="" width={28} height={28} />
            <span>MonthFin Admin</span>
          </header>
        ) : null}
        <main className="page" key={location.pathname}>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/coach" element={<CoachPage />} />
            <Route path="/support" element={<SupportPage role={me.role} />} />
            <Route path="/team" element={<TeamPage me={me} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
