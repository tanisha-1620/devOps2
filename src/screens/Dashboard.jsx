import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CalendarHeart,
  ClipboardList,
  Droplets,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import StatusBadge from '../components/StatusBadge';

export default function Dashboard({ user, onNavigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch('/api/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return <div className="alert-banner alert-error">{error}</div>;
  }

  if (!data) {
    return <div className="card">Loading MySQL operational telemetry...</div>;
  }

  const { analysis, donorStats, requestStats, activeCampaigns, recentRequests, trend } = data;
  const { summary, bloodAnalysis, priorityActions } = analysis;
  const maxTrendUnits = Math.max(1, ...trend.map((t) => t.units || 0));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <section className="kpi-grid" aria-label="Key clinical metrics">
        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Total Blood Units</span>
            <Droplets size={17} style={{ color: 'var(--brand)' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{summary.totalUnits}u</div>
          <div className="kpi-sub">
            {summary.utilizationPct}% of {summary.totalCapacity}u cold-chain capacity
          </div>
        </article>

        <article className="card kpi-card">
          <div className="kpi-label">
            <span>AI Readiness Index</span>
            <Sparkles size={17} style={{ color: '#818cf8' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{summary.readinessIndex}/100</div>
          <div className="kpi-sub">
            {summary.criticalCount} critical · {summary.warningCount} watch alerts
          </div>
        </article>

        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Open Requests</span>
            <ClipboardList size={17} style={{ color: '#f59e0b' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{requestStats.pending || 0}</div>
          <div className="kpi-sub">
            {requestStats.criticalOpen || 0} critical priority pending
          </div>
        </article>

        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Eligible Donors</span>
            <Users size={17} style={{ color: '#22c55e' }} aria-hidden="true" />
          </div>
          <div className="kpi-value">{donorStats.eligible || 0}</div>
          <div className="kpi-sub">Out of {donorStats.total || 0} registered in MySQL</div>
        </article>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Activity size={18} style={{ color: 'var(--brand)' }} aria-hidden="true" />
              <span>Blood Vault Capacity vs Stock</span>
            </h2>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('inventory')}>
              Manage Vaults
            </button>
          </div>
          <svg
            viewBox="0 0 560 220"
            style={{ inlineSize: '100%', blockSize: 'auto', display: 'block' }}
            role="img"
            aria-label="Bar chart of blood inventory units by blood type"
          >
            {bloodAnalysis.map((b, i) => {
              const x = 18 + i * 67;
              const maxH = 145;
              const barH = Math.max(6, Math.round((b.units / Math.max(1, b.capacity)) * maxH));
              const y = 172 - barH;
              const fill =
                b.riskLevel === 'Critical'
                  ? '#e11d48'
                  : b.riskLevel === 'Warning'
                  ? '#d97706'
                  : '#16a34a';
              return (
                <g key={b.blood_type}>
                  <rect
                    x={x}
                    y={27}
                    width={42}
                    height={maxH}
                    rx={8}
                    fill="currentColor"
                    opacity={0.08}
                  />
                  <rect x={x} y={y} width={42} height={barH} rx={8} fill={fill} />
                  <text
                    x={x + 21}
                    y={y - 6}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="currentColor"
                  >
                    {b.units}u
                  </text>
                  <text
                    x={x + 21}
                    y={196}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill="currentColor"
                  >
                    {b.blood_type}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        <section className="card ai-panel">
          <div className="card-header">
            <h2 className="card-title">
              <Bot size={18} style={{ color: '#818cf8' }} aria-hidden="true" />
              <span>AI Risk &amp; Shortage Intelligence</span>
            </h2>
            <button type="button" className="btn btn-sm btn-ai" onClick={() => onNavigate('ai')}>
              Open Copilot
            </button>
          </div>
          {priorityActions.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              All blood groups are currently within optimal operational thresholds.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              {priorityActions.map((act) => (
                <div
                  key={act.blood_type}
                  style={{
                    padding: '0.75rem',
                    borderRadius: '10px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="blood-type-pill">{act.blood_type}</span>
                    <StatusBadge label={act.riskLevel} />
                  </div>
                  <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                    {act.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <AlertTriangle size={18} style={{ color: '#f59e0b' }} aria-hidden="true" />
              <span>Recent Hospital Requests</span>
            </h2>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('requests')}>
              View All
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {recentRequests.map((r) => (
              <div
                key={r.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.7rem 0.85rem',
                  borderRadius: '10px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{r.hospital}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {r.units} units · {r.blood_type} {r.patient_ref ? `· Ref ${r.patient_ref}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <StatusBadge label={r.urgency} />
                  <StatusBadge label={r.status} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <CalendarHeart size={18} style={{ color: '#38bdf8' }} aria-hidden="true" />
              <span>Collections Trend &amp; Active Drives</span>
            </h2>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('campaigns')}>
              Campaigns
            </button>
          </div>

          <div style={{ marginBlockEnd: '1rem' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBlockEnd: '0.4rem' }}>
              Recent Daily Units Collected (MySQL Donations Ledger)
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem', blockSize: '78px' }}>
              {trend.map((t) => {
                const h = Math.max(14, Math.round((t.units / maxTrendUnits) * 64));
                return (
                  <div
                    key={t.day}
                    style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}
                    title={`${t.day}: ${t.units} units`}
                  >
                    <div
                      style={{
                        inlineSize: '100%',
                        blockSize: `${h}px`,
                        borderRadius: '6px 6px 2px 2px',
                        background: 'linear-gradient(180deg, #fb7185, #e11d48)',
                      }}
                    />
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                      {t.day.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {activeCampaigns.slice(0, 2).map((c) => (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.6rem 0.75rem',
                  borderRadius: '10px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{c.name}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {c.location} · {c.event_date}
                  </div>
                </div>
                <StatusBadge label={c.status} />
              </div>
            ))}
          </div>
          {user?.role === 'admin' ? (
            <p style={{ margin: '0.75rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Signed in as Admin — all vault adjustments and request approvals are audited in MySQL.
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
