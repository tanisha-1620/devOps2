import { Bot, Database, Menu, Moon, Sun } from 'lucide-react';
import { getScreensForRole } from '../lib/nav';

export default function Topbar({
  user,
  current,
  setCurrent,
  onOpenMobile,
  themeScheme,
  onToggleTheme,
  criticalCount = 0,
}) {
  const screenMeta = getScreensForRole(user?.role || 'donor').find((s) => s.id === current);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="btn btn-sm mobile-menu-btn"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
        >
          <Menu size={18} aria-hidden="true" />
        </button>
        <div>
          <h1 className="topbar-title">{screenMeta?.label || 'HemoCore AI'}</h1>
        </div>
      </div>

      <div className="topbar-actions">
        <span className="badge badge-info" title="Connected to persistent MySQL database">
          <Database size={13} aria-hidden="true" />
          <span>MySQL Live</span>
        </span>

        {criticalCount > 0 ? (
          <button
            type="button"
            className="badge badge-critical"
            style={{ cursor: 'pointer' }}
            onClick={() => setCurrent('inventory')}
          >
            <span>{criticalCount} Critical Stock</span>
          </button>
        ) : null}

        <button
          type="button"
          className="btn btn-sm btn-ai"
          onClick={() => setCurrent('ai')}
        >
          <Bot size={16} aria-hidden="true" />
          <span>Ask AI</span>
        </button>

        <button
          type="button"
          className="btn btn-sm"
          onClick={onToggleTheme}
          aria-label={themeScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title="Toggle light/dark theme"
        >
          {themeScheme === 'dark' ? (
            <Sun size={16} aria-hidden="true" />
          ) : (
            <Moon size={16} aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
