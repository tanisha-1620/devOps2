import { useId, useState } from 'react';
import {
  Bot,
  Building2,
  Database,
  Droplets,
  Eye,
  EyeOff,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch, BLOOD_TYPES } from '../lib/api';

const DEMO_ROLES = [
  {
    role: 'admin',
    title: 'Blood Bank Admin',
    user: 'Dr. Ananya Rao',
    email: 'admin@hemocore.org',
    desc: 'Full inventory, request fulfillment, donor management, audit & AI settings',
    Icon: ShieldCheck,
  },
  {
    role: 'hospital',
    title: 'Hospital Staff',
    user: 'Dr. Vikram Mehta',
    email: 'hospital@hemocore.org',
    desc: 'Submit urgent blood requests, check stock, run AI donor matching',
    Icon: Building2,
  },
  {
    role: 'donor',
    title: 'Registered Donor',
    user: 'Rahul Kulkarni (O-)',
    email: 'donor@hemocore.org',
    desc: 'Personal donor card, AI eligibility check-in, blood drive RSVPs',
    Icon: HeartHandshake,
  },
];

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [email, setEmail] = useState('admin@hemocore.org');
  const [password, setPassword] = useState('Password123!');

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState('donor');
  const [regBlood, setRegBlood] = useState('O+');
  const [regCity, setRegCity] = useState('Pune');
  const [regPhone, setRegPhone] = useState('');
  const [regHospital, setRegHospital] = useState('');

  const emailErrId = useId();
  const passErrId = useId();

  async function handleDemo(role) {
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      onAuthenticated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      onAuthenticated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName,
          email: regEmail,
          password: regPassword,
          role: regRole,
          blood_type: regBlood,
          city: regCity,
          phone: regPhone,
          hospital_name: regHospital,
        }),
      });
      onAuthenticated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-layout">
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div className="brand-icon" aria-hidden="true">
              <Droplets size={24} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.45rem', letterSpacing: '-0.02em' }}>HemoCore AI</h1>
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                Multi-Role Blood Bank Operations &amp; Clinical Intelligence
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span className="badge badge-info">
              <Database size={13} aria-hidden="true" />
              <span>MySQL Persistent Database</span>
            </span>
            <span className="badge badge-optimal">
              <Bot size={13} aria-hidden="true" />
              <span>AI Shortage &amp; Donor Matching</span>
            </span>
            <span className="badge badge-neutral">
              <Sparkles size={13} aria-hidden="true" />
              <span>Admin · Hospital · Donor</span>
            </span>
          </div>

          <div>
            <h2 style={{ margin: '0 0 0.6rem', fontSize: '0.95rem', color: 'var(--text-muted)' }}>
              Instant Demo Access (1-Click Role Switch)
            </h2>
            <div className="demo-cards">
              {DEMO_ROLES.map((item) => {
                const Icon = item.Icon;
                return (
                  <button
                    key={item.role}
                    type="button"
                    className="demo-btn"
                    disabled={loading}
                    onClick={() => handleDemo(item.role)}
                  >
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                      <span className="blood-type-pill" style={{ padding: '0.45rem' }} aria-hidden="true">
                        <Icon size={18} />
                      </span>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                          {item.title} — <span style={{ color: 'var(--brand)' }}>{item.user}</span>
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                          {item.desc}
                        </div>
                      </div>
                    </div>
                    <span className="btn btn-sm btn-primary" aria-hidden="true">Enter</span>
                  </button>
                );
              })}
            </div>
          </div>

          <p style={{ margin: 'auto 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Demo credentials: <code>admin@hemocore.org</code> / <code>Password123!</code>
          </p>
        </section>

        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem' }} role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`btn ${mode === 'login' ? 'btn-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`btn ${mode === 'register' ? 'btn-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Create Account
            </button>
          </div>

          {error ? (
            <div className="alert-banner alert-error" role="alert">
              <span>{error}</span>
            </div>
          ) : null}

          {mode === 'login' ? (
            <form method="post" className="form-stack" onSubmit={handleLogin}>
              <div className="field">
                <label htmlFor="login-email">Email address</label>
                <span className="field-hint">Format: name@hemocore.org</span>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  className="input"
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  data-error={emailErrId}
                />
                <div id={emailErrId} className="error-msg">
                  <span role="img" aria-label="Error">!</span> Please enter a valid email address.
                </div>
              </div>

              <div className="field">
                <label htmlFor="login-password">Password</label>
                <div className="password-wrap">
                  <input
                    id="login-password"
                    name="password"
                    type={showPass ? 'text' : 'password'}
                    className="input"
                    autoComplete="current-password"
                    enterKeyHint="done"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    data-error={passErrId}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-pressed={showPass}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPass((v) => !v)}
                  >
                    {showPass ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
                <div id={passErrId} className="error-msg">
                  <span role="img" aria-label="Error">!</span> Password is required.
                </div>
              </div>

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form method="post" className="form-stack" onSubmit={handleRegister}>
              <fieldset className="fieldset-clean">
                <legend>Account role</legend>
                <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="role"
                      value="donor"
                      checked={regRole === 'donor'}
                      onChange={() => setRegRole('donor')}
                    />
                    <span>Blood Donor</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="role"
                      value="hospital"
                      checked={regRole === 'hospital'}
                      onChange={() => setRegRole('hospital')}
                    />
                    <span>Hospital Staff</span>
                  </label>
                </div>
              </fieldset>

              <div className="field">
                <label htmlFor="reg-name">Full name</label>
                <input
                  id="reg-name"
                  name="name"
                  type="text"
                  className="input"
                  autoComplete="name"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                />
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="reg-email">Email</label>
                  <input
                    id="reg-email"
                    name="email"
                    type="email"
                    className="input"
                    autoComplete="username"
                    spellCheck={false}
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="reg-pass">Password (8+ chars)</label>
                  <input
                    id="reg-pass"
                    name="password"
                    type="password"
                    className="input"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="reg-blood">Blood group</label>
                  <select
                    id="reg-blood"
                    name="blood_type"
                    className="select"
                    value={regBlood}
                    onChange={(e) => setRegBlood(e.target.value)}
                  >
                    {BLOOD_TYPES.map((bt) => (
                      <option key={bt} value={bt}>{bt}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="reg-city">City</label>
                  <input
                    id="reg-city"
                    name="city"
                    type="text"
                    className="input"
                    required
                    value={regCity}
                    onChange={(e) => setRegCity(e.target.value)}
                  />
                </div>
              </div>

              {regRole === 'hospital' ? (
                <div className="field">
                  <label htmlFor="reg-hospital">Hospital / Clinic name</label>
                  <input
                    id="reg-hospital"
                    name="hospital_name"
                    type="text"
                    className="input"
                    required
                    value={regHospital}
                    onChange={(e) => setRegHospital(e.target.value)}
                  />
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="reg-phone">Phone number</label>
                  <input
                    id="reg-phone"
                    name="phone"
                    type="tel"
                    className="input"
                    autoComplete="tel"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                  />
                </div>
              )}

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Creating account...' : 'Create Account'}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
