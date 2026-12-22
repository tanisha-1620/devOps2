import { useEffect, useState } from 'react';
import { Bot, Monitor, Moon, Settings as SettingsIcon, Sun, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';

export default function Settings({ user, themePref, onSetThemePref, systemIsDark }) {
  const [users, setUsers] = useState([]);
  const [bankName, setBankName] = useState('HemoCore Regional Blood Center');
  const [aiProvider, setAiProvider] = useState('auto');
  const [aiModel, setAiModel] = useState('gemini-2.5-flash');
  const [geminiKey, setGeminiKey] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function refreshAll() {
    try {
      const [uRes, sRes] = await Promise.all([
        apiFetch('/api/users'),
        apiFetch('/api/settings'),
      ]);
      setUsers(uRes.users);
      setBankName(sRes.settings.bank_name || 'HemoCore Regional Blood Center');
      setAiProvider(sRes.settings.ai_provider || 'auto');
      setAiModel(sRes.settings.ai_model || 'gemini-2.5-flash');
      setGeminiKey(sRes.settings.gemini_api_key || '');
      setOpenaiKey(sRes.settings.openai_api_key || '');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([apiFetch('/api/users'), apiFetch('/api/settings')])
      .then(([uRes, sRes]) => {
        if (!active) return;
        setUsers(uRes.users);
        setBankName(sRes.settings.bank_name || 'HemoCore Regional Blood Center');
        setAiProvider(sRes.settings.ai_provider || 'auto');
        setAiModel(sRes.settings.ai_model || 'gemini-2.5-flash');
        setGeminiKey(sRes.settings.gemini_api_key || '');
        setOpenaiKey(sRes.settings.openai_api_key || '');
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  async function changeUserRole(targetId, role) {
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/users/${targetId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setNotice('User role updated in MySQL.');
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveSettings(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          bank_name: bankName,
          ai_provider: aiProvider,
          ai_model: aiModel,
          gemini_api_key: geminiKey,
          openai_api_key: openaiKey,
        }),
      });
      setNotice('System & AI settings saved to MySQL.');
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {error ? <div className="alert-banner alert-error" role="alert">{error}</div> : null}
      {notice ? <div className="alert-banner alert-success" role="status">{notice}</div> : null}

      <div className="grid-2">
        <section className="card">
          <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>
            <SettingsIcon size={18} style={{ color: 'var(--brand)' }} aria-hidden="true" />
            <span>Appearance &amp; Color Scheme</span>
          </h2>
          <p style={{ margin: '0 0 0.85rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Follow your operating system theme by default or pin Light / Dark mode for this browser.
          </p>
          <fieldset className="fieldset-clean">
            <legend>Theme preference</legend>
            <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
              {[
                { id: 'system', label: `System (Currently ${systemIsDark ? 'dark' : 'light'})`, Icon: Monitor },
                { id: 'light', label: 'Light', Icon: Sun },
                { id: 'dark', label: 'Dark', Icon: Moon },
              ].map((opt) => {
                const Icon = opt.Icon;
                const active = themePref === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                    onClick={() => onSetThemePref(opt.id)}
                  >
                    <Icon size={15} aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        </section>

        <section className="card">
          <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>
            <Bot size={18} style={{ color: '#818cf8' }} aria-hidden="true" />
            <span>AI Provider &amp; Center Settings</span>
          </h2>
          <form className="form-stack" onSubmit={saveSettings}>
            <div className="field">
              <label htmlFor="set-bank-name">Blood center name</label>
              <input
                id="set-bank-name"
                type="text"
                className="input"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
              />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="set-ai-provider">AI Copilot backend</label>
                <select
                  id="set-ai-provider"
                  className="select"
                  value={aiProvider}
                  onChange={(e) => setAiProvider(e.target.value)}
                >
                  <option value="auto">Auto (LLM if key set, else Built-in Clinical AI)</option>
                  <option value="gemini">Google Gemini API</option>
                  <option value="openai">OpenAI API</option>
                  <option value="local">Local Clinical AI Only</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="set-ai-model">Gemini model</label>
                <input
                  id="set-ai-model"
                  type="text"
                  className="input"
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                />
              </div>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="set-gemini-key">Optional Gemini API key</label>
                <input
                  id="set-gemini-key"
                  type="password"
                  className="input"
                  placeholder="Optional — works offline without key"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="set-openai-key">Optional OpenAI API key</label>
                <input
                  id="set-openai-key"
                  type="password"
                  className="input"
                  placeholder="Optional"
                  value={openaiKey}
                  onChange={(e) => setOpenaiKey(e.target.value)}
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary">Save Settings</button>
          </form>
        </section>
      </div>

      <section className="card">
        <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>
          <Users size={18} style={{ color: 'var(--brand)' }} aria-hidden="true" />
          <span>Multi-User Accounts &amp; Roles (MySQL)</span>
        </h2>

        <div className="table-wrapper" tabIndex={0} role="region" aria-label="User accounts table">
          <table className="data-table">
            <caption>Registered Users ({users.length})</caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Blood</th>
                <th scope="col">City</th>
                <th scope="col">Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <th scope="row">{u.name}</th>
                  <td data-label="Email">{u.email}</td>
                  <td data-label="Blood">{u.blood_type || '—'}</td>
                  <td data-label="City">{u.city || '—'}</td>
                  <td data-label="Role">
                    <select
                      aria-label={`Role for ${u.name}`}
                      className="select"
                      style={{ minBlockSize: '34px', padding: '0.25rem 0.5rem' }}
                      value={u.role}
                      disabled={u.id === user?.id}
                      onChange={(e) => changeUserRole(u.id, e.target.value)}
                    >
                      <option value="admin">admin</option>
                      <option value="hospital">hospital</option>
                      <option value="donor">donor</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
