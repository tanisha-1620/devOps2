import { useEffect, useState } from 'react';
import { Bot, CheckCircle2, Droplets, HeartHandshake, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import StatusBadge from '../components/StatusBadge';

export default function DonorPortal({ onNavigate }) {
  const [profileData, setProfileData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [age, setAge] = useState(27);
  const [weightKg, setWeightKg] = useState(66);
  const [hemoglobin, setHemoglobin] = useState(14.2);
  const [daysSinceLastDonation, setDaysSinceLastDonation] = useState(90);
  const [recentIllness, setRecentIllness] = useState(false);
  const [tattooLast3Months, setTattooLast3Months] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [checking, setChecking] = useState(false);

  async function loadProfile() {
    try {
      const res = await apiFetch('/api/auth/me');
      setProfileData(res);
      if (res.donorProfile) {
        setHemoglobin(res.donorProfile.hemoglobin || 14.0);
        setDaysSinceLastDonation(res.donorProfile.daysSinceLastDonation ?? 90);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadProfile();
  }, []);

  async function runPreScreen(e) {
    e.preventDefault();
    setChecking(true);
    setError('');
    try {
      const res = await apiFetch('/api/ai/eligibility', {
        method: 'POST',
        body: JSON.stringify({
          age: Number(age),
          weightKg: Number(weightKg),
          hemoglobin: Number(hemoglobin),
          daysSinceLastDonation: Number(daysSinceLastDonation),
          recentIllness,
          tattooLast3Months,
        }),
      });
      setAiResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  }

  async function recordDonation() {
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/inventory/donate', {
        method: 'POST',
        body: JSON.stringify({
          units: 1,
          notes: 'Donor self-portal donation check-in',
        }),
      });
      setNotice('Thank you! Your 1-unit donation has been recorded in MySQL.');
      await loadProfile();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!profileData) {
    return <div className="card">Loading your donor card &amp; history...</div>;
  }

  const { user, donorProfile, myDonations } = profileData;
  const daysElapsed = donorProfile?.daysSinceLastDonation ?? 999;
  const cooldownPct = Math.min(100, Math.round((daysElapsed / 56) * 100));
  const cleared = Boolean(donorProfile?.eligible) && daysElapsed >= 56;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {error ? <div className="alert-banner alert-error" role="alert">{error}</div> : null}
      {notice ? <div className="alert-banner alert-success" role="status">{notice}</div> : null}

      <div className="grid-2">
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span className="brand-icon" aria-hidden="true">
                <HeartHandshake size={22} />
              </span>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{user.name}</h2>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Digital Donor ID · {user.city || 'Pune'}
                </div>
              </div>
            </div>
            <span className="blood-type-pill" style={{ fontSize: '1.15rem', padding: '0.45rem 0.9rem' }}>
              {donorProfile?.blood_type || user.blood_type || 'O+'}
            </span>
          </div>

          <div className="kpi-grid">
            <div style={{ padding: '0.75rem', borderRadius: '10px', background: 'var(--bg-elevated)', border: '1px solid var(--border-color)' }}>
              <div className="kpi-label">Total Donations</div>
              <div className="kpi-value" style={{ fontSize: '1.45rem' }}>
                {donorProfile?.total_donations ?? 0}
              </div>
            </div>
            <div style={{ padding: '0.75rem', borderRadius: '10px', background: 'var(--bg-elevated)', border: '1px solid var(--border-color)' }}>
              <div className="kpi-label">Last Hemoglobin</div>
              <div className="kpi-value" style={{ fontSize: '1.45rem' }}>
                {donorProfile?.hemoglobin ?? 13.8} g/dL
              </div>
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', fontSize: '0.84rem' }}>
              <span>56-Day Recovery Window</span>
              <StatusBadge label={cleared ? 'Eligible' : 'Ineligible'} />
            </div>
            <div className="meter-track">
              <div
                className={`meter-fill ${cleared ? 'meter-optimal' : 'meter-warning'}`}
                style={{ inlineSize: `${cooldownPct}%` }}
              />
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
              {cleared
                ? `${daysElapsed} days since last donation — medically cleared to donate today.`
                : `${Math.max(0, 56 - daysElapsed)} days remaining before next whole-blood donation.`}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: 'auto' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!cleared}
              onClick={recordDonation}
            >
              <Droplets size={16} aria-hidden="true" />
              <span>Log Walk-In Donation</span>
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('campaigns')}>
              Browse Blood Drives
            </button>
          </div>
        </section>

        <section className="card ai-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <Bot size={18} style={{ color: '#818cf8' }} aria-hidden="true" />
              <span>AI Donor Eligibility Pre-Screening</span>
            </h2>
          </div>

          <form className="form-stack" onSubmit={runPreScreen}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="ai-age">Age (years)</label>
                <input
                  id="ai-age"
                  type="number"
                  min={16}
                  max={80}
                  className="input"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="ai-weight">Weight (kg)</label>
                <input
                  id="ai-weight"
                  type="number"
                  min={35}
                  max={200}
                  className="input"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="ai-hb">Hemoglobin (g/dL)</label>
                <input
                  id="ai-hb"
                  type="number"
                  step="0.1"
                  min={8}
                  max={20}
                  className="input"
                  value={hemoglobin}
                  onChange={(e) => setHemoglobin(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="ai-days">Days since last donation</label>
                <input
                  id="ai-days"
                  type="number"
                  min={0}
                  max={1000}
                  className="input"
                  value={daysSinceLastDonation}
                  onChange={(e) => setDaysSinceLastDonation(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', fontSize: '0.88rem' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={recentIllness}
                  onChange={(e) => setRecentIllness(e.target.checked)}
                />
                <span>Fever / infection in last 14 days</span>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={tattooLast3Months}
                  onChange={(e) => setTattooLast3Months(e.target.checked)}
                />
                <span>Tattoo / piercing in last 3 months</span>
              </label>
            </div>

            <button type="submit" className="btn btn-ai" disabled={checking}>
              {checking ? 'Evaluating...' : 'Run AI Pre-Screen'}
            </button>
          </form>

          {aiResult ? (
            <div style={{ padding: '0.85rem', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-color)' }}>
              <p style={{ margin: '0 0 0.6rem', fontWeight: 700, fontSize: '0.9rem' }}>
                {aiResult.summary}
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.82rem' }}>
                {aiResult.checks.map((c) => (
                  <div key={c.label} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem' }}>
                    {c.status === 'pass' ? (
                      <CheckCircle2 size={15} style={{ color: '#22c55e', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                    ) : (
                      <XCircle size={15} style={{ color: '#ef4444', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                    )}
                    <span><strong>{c.label}:</strong> {c.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <section className="card">
        <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>My Donation History</h2>
        {myDonations.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>No donations recorded yet for this account.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {myDonations.map((d) => (
              <div
                key={d.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '10px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div>
                  <strong>{d.units} unit ({d.blood_type})</strong> — {d.notes}
                </div>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{d.donated_at}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
