import { useEffect, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { apiFetch } from '../lib/api';

export default function Reports() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/reports')
      .then(setReport)
      .catch((err) => setError(err.message));
  }, []);

  function exportCsv() {
    if (!report) return;
    const rows = [
      ['Blood Type', 'Units', 'Capacity', 'Fill %', 'Expiring Soon', 'Risk Level', 'Risk Score'],
      ...report.analysis.bloodAnalysis.map((b) => [
        b.blood_type,
        b.units,
        b.capacity,
        b.fillPct,
        b.expiring_soon,
        b.riskLevel,
        b.riskScore,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hemocore-inventory-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (error) return <div className="alert-banner alert-error">{error}</div>;
  if (!report) return <div className="card">Generating MySQL analytics...</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h2 className="card-title">
            <BarChart3 size={18} style={{ color: 'var(--brand)' }} aria-hidden="true" />
            <span>Clinical Analytics &amp; MySQL Reports</span>
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Live aggregations across inventory vaults, hospital demand, and donor geography.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={exportCsv}>
          <Download size={16} aria-hidden="true" />
          <span>Export Inventory CSV</span>
        </button>
      </div>

      <div className="grid-2">
        <section className="card">
          <h3 className="card-title" style={{ marginBottom: '0.85rem' }}>Hospital Request Breakdown</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {report.requestsByStatus.map((row) => (
              <div
                key={row.status}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '10px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <strong>{row.status}</strong>
                <span>{row.count} requests ({row.units || 0} units)</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <h3 className="card-title" style={{ marginBottom: '0.85rem' }}>Donor Coverage by City</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {report.donorsByCity.map((c) => (
              <div
                key={c.city}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '10px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <strong>{c.city}</strong>
                <span>{c.count} donors ({c.eligible || 0} eligible)</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card">
        <h3 className="card-title" style={{ marginBottom: '0.85rem' }}>Top Contributing Donors</h3>
        <div className="kpi-grid">
          {report.topDonors.map((d) => (
            <div
              key={d.name}
              style={{
                padding: '0.8rem',
                borderRadius: '12px',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-color)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{d.name}</strong>
                <span className="blood-type-pill">{d.blood_type}</span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                {d.city} · {d.total_donations} lifetime donations
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
