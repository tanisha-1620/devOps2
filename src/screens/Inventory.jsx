import { useEffect, useState } from 'react';
import { Droplets, Plus, SlidersHorizontal, Sparkles } from 'lucide-react';
import { apiFetch, BLOOD_TYPES } from '../lib/api';
import ModalDialog from '../components/ModalDialog';
import StatusBadge from '../components/StatusBadge';

export default function Inventory({ user }) {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [donateOpen, setDonateOpen] = useState(false);

  const [editUnits, setEditUnits] = useState(0);
  const [editExpiring, setEditExpiring] = useState(0);
  const [editThreshold, setEditThreshold] = useState(25);
  const [editLocation, setEditLocation] = useState('');

  const [donBlood, setDonBlood] = useState('O-');
  const [donUnits, setDonUnits] = useState(1);
  const [donNotes, setDonNotes] = useState('Whole blood 450ml');
  const [saving, setSaving] = useState(false);

  async function loadInventory() {
    try {
      const data = await apiFetch('/api/inventory');
      setItems(data.items);
      setSummary(data.summary);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadInventory();
  }, []);

  function openEdit(item) {
    setEditing(item);
    setEditUnits(item.units);
    setEditExpiring(item.expiring_soon);
    setEditThreshold(item.min_threshold);
    setEditLocation(item.storage_location);
  }

  async function saveEdit(e) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError('');
    try {
      await apiFetch(`/api/inventory/${encodeURIComponent(editing.blood_type)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          units: Number(editUnits),
          expiring_soon: Number(editExpiring),
          min_threshold: Number(editThreshold),
          storage_location: editLocation,
        }),
      });
      setEditing(null);
      await loadInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDonate(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch('/api/inventory/donate', {
        method: 'POST',
        body: JSON.stringify({
          blood_type: donBlood,
          units: Number(donUnits),
          notes: donNotes,
        }),
      });
      setDonateOpen(false);
      await loadInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h2 className="card-title">
            <Droplets size={18} style={{ color: 'var(--brand)' }} aria-hidden="true" />
            <span>Cold-Chain Blood Inventory</span>
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            {summary
              ? `${summary.totalUnits} total units across ${summary.utilizationPct}% capacity · ${summary.totalExpiring} units flagged for FIFO dispatch`
              : 'Loading vault metrics...'}
          </p>
        </div>

        {(user?.role === 'admin' || user?.role === 'donor') ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setDonBlood(user?.blood_type || 'O-');
              setDonateOpen(true);
            }}
          >
            <Plus size={17} aria-hidden="true" />
            <span>{user?.role === 'admin' ? 'Log Blood Collection' : 'Record My Donation'}</span>
          </button>
        ) : null}
      </div>

      {error ? <div className="alert-banner alert-error" role="alert">{error}</div> : null}

      <div className="blood-grid">
        {items.map((item) => {
          const meterClass =
            item.riskLevel === 'Critical'
              ? 'meter-critical'
              : item.riskLevel === 'Warning'
              ? 'meter-warning'
              : 'meter-optimal';
          return (
            <article key={item.blood_type} className="card blood-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="blood-type-pill">{item.blood_type}</span>
                <StatusBadge label={item.riskLevel} />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.35rem' }}>
                  <strong style={{ fontSize: '1.45rem', fontVariantNumeric: 'tabular-nums' }}>
                    {item.units}u
                  </strong>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    / {item.capacity}u ({item.fillPct}%)
                  </span>
                </div>
                <div className="meter-track" aria-label={`${item.blood_type} stock ${item.fillPct}%`}>
                  <div className={`meter-fill ${meterClass}`} style={{ inlineSize: `${Math.min(100, item.fillPct)}%` }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                <div>Expiring soon: <strong style={{ color: 'var(--text-primary)' }}>{item.expiring_soon}u</strong></div>
                <div>Pending reqs: <strong style={{ color: 'var(--text-primary)' }}>{item.pendingUnits}u</strong></div>
                <div>Est. supply: <strong style={{ color: 'var(--text-primary)' }}>{item.daysOfSupply}d</strong></div>
                <div>Min floor: <strong style={{ color: 'var(--text-primary)' }}>{item.min_threshold}u</strong></div>
              </div>

              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: '0.35rem', alignItems: 'flex-start', paddingTop: '0.4rem', borderTop: '1px solid var(--border-color)' }}>
                <Sparkles size={14} style={{ color: '#818cf8', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                <span>{item.recommendation}</span>
              </div>

              {user?.role === 'admin' ? (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ marginTop: 'auto' }}
                  onClick={() => openEdit(item)}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  <span>Adjust Vault</span>
                </button>
              ) : null}
            </article>
          );
        })}
      </div>

      <ModalDialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Adjust ${editing.blood_type} Vault` : 'Adjust Vault'}
      >
        <form className="form-stack" onSubmit={saveEdit}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="inv-units">Units in stock</label>
              <input
                id="inv-units"
                type="number"
                min={0}
                max={editing?.capacity || 500}
                className="input"
                required
                autoFocus
                value={editUnits}
                onChange={(e) => setEditUnits(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="inv-expiring">Expiring soon (units)</label>
              <input
                id="inv-expiring"
                type="number"
                min={0}
                className="input"
                required
                value={editExpiring}
                onChange={(e) => setEditExpiring(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="inv-threshold">Min threshold alert</label>
              <input
                id="inv-threshold"
                type="number"
                min={1}
                className="input"
                required
                value={editThreshold}
                onChange={(e) => setEditThreshold(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="inv-loc">Cold storage location</label>
              <input
                id="inv-loc"
                type="text"
                className="input"
                required
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Vault'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={donateOpen}
        onClose={() => setDonateOpen(false)}
        title="Record Blood Donation into MySQL"
      >
        <form className="form-stack" onSubmit={handleDonate}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="don-blood">Blood group</label>
              <select
                id="don-blood"
                className="select"
                value={donBlood}
                onChange={(e) => setDonBlood(e.target.value)}
              >
                {BLOOD_TYPES.map((bt) => (
                  <option key={bt} value={bt}>{bt}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="don-units">Units collected</label>
              <input
                id="don-units"
                type="number"
                min={1}
                max={4}
                className="input"
                required
                value={donUnits}
                onChange={(e) => setDonUnits(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="don-notes">Collection notes</label>
            <input
              id="don-notes"
              type="text"
              className="input"
              value={donNotes}
              onChange={(e) => setDonNotes(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <button type="button" className="btn" onClick={() => setDonateOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Recording...' : 'Record Donation'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
