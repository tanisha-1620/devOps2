import {
  Droplets,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import { getScreensForRole } from '../lib/nav';

export default function Sidebar({
  user,
  current,
  setCurrent,
  mobileOpen,
  onCloseMobile,
  onLogout,
}) {
  const items = getScreensForRole(user?.role || 'donor');
  const initials = (user?.name || 'HC')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <aside
      className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}
      aria-label="Primary navigation"
    >
      <div className="brand-lockup">
        <div className="brand-icon" aria-hidden="true">
          <Droplets size={22} />
        </div>
        <div style={{ minInlineSize: 0, flex: 1 }}>
          <p className="brand-title">HemoCore AI</p>
          <p className="brand-sub">MySQL Clinical Network</p>
        </div>
        {mobileOpen ? (
          <button
            type="button"
            className="btn btn-sm"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav>
        <ul className="nav-list">
          {items.map((item) => {
            const Icon = item.icon;
            const active = current === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={`nav-btn ${active ? 'active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setCurrent(item.id);
                    onCloseMobile?.();
                  }}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.badge ? <span className="nav-badge">{item.badge}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="sidebar-footer">
        <div className="user-chip">
          <div className="user-avatar" aria-hidden="true">
            {initials}
          </div>
          <div style={{ minInlineSize: 0, flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user?.name}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.3rem', textTransform: 'capitalize' }}>
              <ShieldCheck size={12} aria-hidden="true" />
              <span>{user?.role} {user?.blood_type ? `· ${user.blood_type}` : ''}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          className="nav-btn"
          onClick={onLogout}
          style={{ color: '#fda4af' }}
        >
          <LogOut size={17} aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}
