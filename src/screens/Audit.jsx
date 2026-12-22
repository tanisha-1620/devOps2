import { useEffect, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { apiFetch } from '../lib/api';

export default function Audit() {
  const [logs, setLogs] = useState([]);
  const [roleFilter, setRoleFilter] = useState('all');
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch(`/api/audit?role=${encodeURIComponent(roleFilter)}`)
      .then((res) => setLogs(res.logs))
      .catch((err) => setError(err.message));
  }, [roleFilter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <h2 className="card-title">
          <ScrollText size={18} style={{ color: 'var(--brand)' }} aria-hidden="true" />
          <span>MySQL Audit Trail</span>
        </h2>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          {['all', 'admin', 'hospital', 'donor'].map((r) => (
            <button
              key={r}
              type="button"
              className={`btn btn-sm ${roleFilter === r ? 'btn-primary' : ''}`}
              onClick={() => setRoleFilter(r)}
              style={{ textTransform: 'capitalize' }}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {error ? <div className="alert-banner alert-error">{error}</div> : null}

      <div className="table-wrapper" tabIndex={0} role="region" aria-label="Audit trail table">
        <table className="data-table">
          <caption>Recorded System &amp; Clinical Actions ({logs.length})</caption>
          <thead>
            <tr>
              <th scope="col">Action</th>
              <th scope="col">Actor</th>
              <th scope="col">Role</th>
              <th scope="col">Details</th>
              <th scope="col">Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id}>
                <th scope="row">{log.action}</th>
                <td data-label="Actor">{log.user_name}</td>
                <td data-label="Role" style={{ textTransform: 'capitalize' }}>
                  <span className="badge badge-neutral">{log.user_role}</span>
                </td>
                <td data-label="Details" style={{ color: 'var(--text-muted)' }}>{log.details || '—'}</td>
                <td data-label="Timestamp" style={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.82rem' }}>
                  {log.created_at}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
