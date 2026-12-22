import { useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import { getScreensForRole } from './lib/nav';
import Topbar from './components/Topbar';
import AuthScreen from './screens/AuthScreen';
import Dashboard from './screens/Dashboard';
import DonorPortal from './screens/DonorPortal';
import Inventory from './screens/Inventory';
import Donors from './screens/Donors';
import Requests from './screens/Requests';
import Campaigns from './screens/Campaigns';
import AiCopilot from './screens/AiCopilot';
import Reports from './screens/Reports';
import Audit from './screens/Audit';
import Settings from './screens/Settings';
import { apiFetch, getStoredToken, setStoredToken } from './lib/api';

function readStoredThemePref() {
  try {
    const val = localStorage.getItem('color-scheme');
    return val === 'light' || val === 'dark' ? val : 'system';
  } catch {
    return 'system';
  }
}

function applyThemePref(pref) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  try {
    if (pref === 'system') {
      localStorage.removeItem('color-scheme');
      if (meta) meta.content = 'light dark';
    } else {
      localStorage.setItem('color-scheme', pref);
      if (meta) meta.content = pref;
    }
  } catch {
    if (meta) meta.content = pref === 'system' ? 'light dark' : pref;
  }
}

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(() => Boolean(getStoredToken()));
  const [screen, setScreen] = useState('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [criticalCount, setCriticalCount] = useState(0);

  const [themePref, setThemePref] = useState(readStoredThemePref);
  const [systemIsDark, setSystemIsDark] = useState(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemIsDark(e.matches);
    mq.addEventListener('change', onChange);

    const onStorage = (e) => {
      if (e.key === 'color-scheme') {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
        setThemePref(next);
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.content = next === 'system' ? 'light dark' : next;
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      mq.removeEventListener('change', onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;
    apiFetch('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        setScreen(res.user.role === 'donor' ? 'donor-portal' : 'dashboard');
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    apiFetch('/api/ai/risk')
      .then((res) => setCriticalCount(res.summary?.criticalCount || 0))
      .catch(() => {});
  }, [user, screen]);

  function handleSetThemePref(pref) {
    setThemePref(pref);
    applyThemePref(pref);
  }

  const effectiveScheme = themePref === 'system' ? (systemIsDark ? 'dark' : 'light') : themePref;

  function handleQuickToggleTheme() {
    const target = effectiveScheme === 'dark' ? 'light' : 'dark';
    const sysScheme = systemIsDark ? 'dark' : 'light';
    handleSetThemePref(target === sysScheme ? 'system' : target);
  }

  function handleAuthenticated({ token, user: nextUser }) {
    setStoredToken(token);
    setUser(nextUser);
    setScreen(nextUser.role === 'donor' ? 'donor-portal' : 'dashboard');
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
    setMobileOpen(false);
  }

  if (booting) {
    return (
      <div className="auth-shell">
        <div className="card">Connecting to HemoCore MySQL database...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const allowedIds = getScreensForRole(user.role).map((s) => s.id);
  const activeScreen = allowedIds.includes(screen) ? screen : allowedIds[0];

  const renderScreen = () => {
    switch (activeScreen) {
      case 'dashboard':
        return <Dashboard user={user} onNavigate={setScreen} />;
      case 'donor-portal':
        return <DonorPortal onNavigate={setScreen} />;
      case 'inventory':
        return <Inventory user={user} />;
      case 'donors':
        return <Donors user={user} />;
      case 'requests':
        return <Requests user={user} />;
      case 'campaigns':
        return <Campaigns user={user} />;
      case 'ai':
        return <AiCopilot user={user} />;
      case 'reports':
        return <Reports />;
      case 'audit':
        return <Audit />;
      case 'settings':
        return (
          <Settings
            user={user}
            themePref={themePref}
            onSetThemePref={handleSetThemePref}
            systemIsDark={systemIsDark}
          />
        );
      default:
        return <Dashboard user={user} onNavigate={setScreen} />;
    }
  };

  return (
    <div className="app-shell">
      <Sidebar
        user={user}
        current={activeScreen}
        setCurrent={setScreen}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogout}
      />

      <div className="main-area">
        <Topbar
          user={user}
          current={activeScreen}
          setCurrent={setScreen}
          onOpenMobile={() => setMobileOpen(true)}
          themeScheme={effectiveScheme}
          onToggleTheme={handleQuickToggleTheme}
          criticalCount={criticalCount}
        />

        <main className="content-wrap">{renderScreen()}</main>
      </div>
    </div>
  );
}
