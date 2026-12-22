import { useEffect, useState } from 'react';
import { Bot, Check, ClipboardList, Copy, Plus, X } from 'lucide-react';
import { apiFetch, BLOOD_TYPES } from '../lib/api';
import ModalDialog from '../components/ModalDialog';
import StatusBadge from '../components/StatusBadge';

export default function Requests({ user }) {
  const [requests, setRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [newOpen, setNewOpen] = useState(false);
  const [hospital, setHospital] = useState(user?.hospital_name || 'City General Hospital');
  const [bloodType, setBloodType] = useState('O-');
  const [units, setUnits] = useState(4);
  const [urgency, setUrgency] = useState('Critical');
  const [patientRef, setPatientRef] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [matchResult, setMatchResult] = useState(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function loadRequests() {
    try {
      const data = await apiFetch('/api/requests');
      setRequests(data.requests);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadRequests();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch('/api/requests', {
        method: 'POST',
        body: JSON.stringify({
          hospital,
          blood_type: bloodType,
          units: Number(units),
          urgency,
          patient_ref: patientRef,
          notes,
        }),
      });
      setNewOpen(false);
      setPatientRef('');
      setNotes('');
      setNotice('Hospital blood request submitted to MySQL queue.');
      await loadRequests();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(reqId, status, dispatchBloodType) {
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/requests/${reqId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, dispatchBloodType }),
      });
      setNotice(`Request #${reqId} marked as ${status}.`);
      await loadRequests();
    } catch (err) {
      setError(err.message);
    }
  }

  async function runAiMatch(reqId) {
    setMatchLoading(true);
    setError('');
    setCopied(false);
    try {
      const res = await apiFetch(`/api/ai/match-donors/${reqId}`);
      setMatchResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setMatchLoading(false);
    }
  }

  const visible = requests.filter((r) => statusFilter === 'ALL' || r.status === statusFilter);
  const canCreate = user?.role === 'admin' || user?.role === 'hospital';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <ClipboardList size={18} style={{ color: 'var(--brand)' }} aria-hidden="true" />
          <span style={{ fontWeight: 700 }}>Filter:</span>
          {['ALL', 'Pending', 'Approved', 'Fulfilled', 'Rejected'].map((st) => (
            <button
              key={st}
              type="button"
              className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>

        {canCreate ? (
          <button type="button" className="btn btn-primary" onClick={() => setNewOpen(true)}>
            <Plus size={17} aria-hidden="true" />
            <span>New Hospital Request</span>
          </button>
        ) : null}
      </div>

      {error ? <div className="alert-banner alert-error" role="alert">{error}</div> : null}
      {notice ? <div className="alert-banner alert-success" role="status">{notice}</div> : null}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        {visible.map((r) => (
          <article key={r.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <span className="blood-type-pill">{r.blood_type}</span>
                <strong style={{ fontSize: '1.05rem' }}>{r.hospital}</strong>
                <StatusBadge label={r.urgency} />
                <StatusBadge label={r.status} />
              </div>
              <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                <strong>{r.units} units needed</strong>
                {r.patient_ref ? ` · Case ${r.patient_ref}` : ''}
                {r.notes ? ` · ${r.notes}` : ''}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {canCreate && (r.status === 'Pending' || r.status === 'Approved') ? (
                <button
                  type="button"
                  className="btn btn-sm btn-ai"
                  disabled={matchLoading}
                  onClick={() => runAiMatch(r.id)}
                >
                  <Bot size={15} aria-hidden="true" />
                  <span>AI Match Donors</span>
                </button>
              ) : null}

              {user?.role === 'admin' && r.status === 'Pending' ? (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => updateStatus(r.id, 'Approved')}
                >
                  <Check size={14} aria-hidden="true" />
                  <span>Approve</span>
                </button>
              ) : null}

              {user?.role === 'admin' && (r.status === 'Pending' || r.status === 'Approved') ? (
                <>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => updateStatus(r.id, 'Fulfilled')}
                  >
                    <span>Fulfill &amp; Deduct Stock</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => updateStatus(r.id, 'Rejected')}
                  >
                    <X size={14} aria-hidden="true" />
                    <span>Reject</span>
                  </button>
                </>
              ) : null}
            </div>
          </article>
        ))}
      </div>

      <ModalDialog open={newOpen} onClose={() => setNewOpen(false)} title="Submit Hospital Blood Request">
        <form className="form-stack" onSubmit={handleCreate}>
          <div className="field">
            <label htmlFor="req-hospital">Hospital / Clinical Unit</label>
            <input
              id="req-hospital"
              type="text"
              className="input"
              required
              autoFocus
              value={hospital}
              onChange={(e) => setHospital(e.target.value)}
            />
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="req-blood">Blood group</label>
              <select
                id="req-blood"
                className="select"
                value={bloodType}
                onChange={(e) => setBloodType(e.target.value)}
              >
                {BLOOD_TYPES.map((bt) => (
                  <option key={bt} value={bt}>{bt}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="req-units">Units required</label>
              <input
                id="req-units"
                type="number"
                min={1}
                max={40}
                className="input"
                required
                value={units}
                onChange={(e) => setUnits(e.target.value)}
              />
            </div>
          </div>

          <fieldset className="fieldset-clean">
            <legend>Clinical urgency</legend>
            <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
              {['Critical', 'Urgent', 'Routine'].map((u) => (
                <label key={u} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="urgency"
                    value={u}
                    checked={urgency === u}
                    onChange={() => setUrgency(u)}
                  />
                  <span>{u}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="req-ref">Patient / Case reference</label>
              <input
                id="req-ref"
                type="text"
                className="input"
                placeholder="e.g. ICU-512"
                value={patientRef}
                onChange={(e) => setPatientRef(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="req-notes">Clinical notes</label>
              <input
                id="req-notes"
                type="text"
                className="input"
                placeholder="Cross-match / ward notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <button type="button" className="btn" onClick={() => setNewOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(matchResult)}
        onClose={() => setMatchResult(null)}
        title={
          matchResult
            ? `AI Smart Donor Match — ${matchResult.request.hospital} (${matchResult.request.blood_type})`
            : 'AI Smart Donor Match'
        }
      >
        {matchResult ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Compatible donor groups: <strong>{matchResult.compatibleTypes.join(', ')}</strong> ·{' '}
              <strong>{matchResult.eligibleMatchesCount}</strong> currently eligible matches found in MySQL.
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', maxBlockSize: '260px', overflowY: 'auto' }}>
              {matchResult.matches.map((m) => (
                <div
                  key={m.donorId}
                  style={{
                    padding: '0.7rem 0.85rem',
                    borderRadius: '10px',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.75rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {m.name} <span className="blood-type-pill" style={{ marginInlineStart: '0.35rem', fontSize: '0.75rem' }}>{m.blood_type}</span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      {m.city} · {m.phone} · {m.reasons.join(' · ')}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <StatusBadge label={m.eligibleNow ? 'Eligible' : 'Ineligible'} />
                    <span className="badge badge-info">{m.matchScore}% match</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="card ai-panel" style={{ padding: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <strong style={{ fontSize: '0.85rem' }}>AI-Generated Donor Outreach SMS</strong>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(matchResult.outreachDraft);
                    setCopied(true);
                  }}
                >
                  <Copy size={13} aria-hidden="true" />
                  <span>{copied ? 'Copied' : 'Copy Copy'}</span>
                </button>
              </div>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                {matchResult.outreachDraft}
              </p>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}
