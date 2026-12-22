import { useEffect, useId, useMemo, useState } from 'react';
import { ArrowUpDown, Plus, Search, Trash2, UserCheck, UserX } from 'lucide-react';
import { apiFetch, BLOOD_TYPES } from '../lib/api';
import ModalDialog from '../components/ModalDialog';
import StatusBadge from '../components/StatusBadge';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export default function Donors({ user }) {
  const [donors, setDonors] = useState([]);
  const [query, setQuery] = useState('');
  const [bloodFilter, setBloodFilter] = useState('ALL');
  const [sortCol, setSortCol] = useState('name');
  const [sortDir, setSortDir] = useState('ascending');
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [bloodType, setBloodType] = useState('O+');
  const [city, setCity] = useState('Pune');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [hemoglobin, setHemoglobin] = useState('13.8');
  const [saving, setSaving] = useState(false);

  const captionId = useId();

  async function loadDonors() {
    try {
      const data = await apiFetch('/api/donors');
      setDonors(data.donors);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadDonors();
  }, []);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = donors.filter((d) => {
      if (bloodFilter !== 'ALL' && d.blood_type !== bloodFilter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.city.toLowerCase().includes(q) ||
        d.blood_type.toLowerCase().includes(q) ||
        (d.phone || '').toLowerCase().includes(q)
      );
    });

    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortCol === 'total_donations' || sortCol === 'hemoglobin') {
        return factor * ((Number(a[sortCol]) || 0) - (Number(b[sortCol]) || 0));
      }
      return factor * collator.compare(String(a[sortCol] || ''), String(b[sortCol] || ''));
    });
  }, [donors, query, bloodFilter, sortCol, sortDir]);

  function handleSort(col, label) {
    const nextDir = sortCol === col && sortDir === 'ascending' ? 'descending' : 'ascending';
    setSortCol(col);
    setSortDir(nextDir);
    setStatusMsg(`Sorted by ${label}, ${nextDir}, ${filteredAndSorted.length} rows`);
  }

  async function handleAdd(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch('/api/donors', {
        method: 'POST',
        body: JSON.stringify({
          name,
          blood_type: bloodType,
          city,
          phone,
          email,
          hemoglobin: Number(hemoglobin),
        }),
      });
      setAddOpen(false);
      setName('');
      setPhone('');
      setEmail('');
      await loadDonors();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleEligible(donor) {
    try {
      await apiFetch(`/api/donors/${donor.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ eligible: donor.eligible ? 0 : 1 }),
      });
      await loadDonors();
    } catch (err) {
      setError(err.message);
    }
  }

  async function removeDonor(donor) {
    try {
      await apiFetch(`/api/donors/${donor.id}`, { method: 'DELETE' });
      await loadDonors();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <search style={{ flex: 1, minInlineSize: '260px' }}>
          <form
            onSubmit={(e) => e.preventDefault()}
            style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}
          >
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search size={16} style={{ position: 'absolute', insetInlineStart: '0.75rem', insetBlockStart: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} aria-hidden="true" />
              <label htmlFor="donor-search" className="visually-hidden">Search donors</label>
              <input
                id="donor-search"
                type="search"
                className="input"
                style={{ paddingInlineStart: '2.25rem' }}
                placeholder="Search by donor name, city, phone..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div style={{ minInlineSize: '150px' }}>
              <label htmlFor="donor-blood-filter" className="visually-hidden">Filter by blood group</label>
              <select
                id="donor-blood-filter"
                className="select"
                value={bloodFilter}
                onChange={(e) => setBloodFilter(e.target.value)}
              >
                <option value="ALL">All Blood Groups</option>
                {BLOOD_TYPES.map((bt) => (
                  <option key={bt} value={bt}>{bt}</option>
                ))}
              </select>
            </div>
          </form>
        </search>

        {user?.role === 'admin' ? (
          <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
            <Plus size={17} aria-hidden="true" />
            <span>Register Donor</span>
          </button>
        ) : null}
      </div>

      {error ? <div className="alert-banner alert-error" role="alert">{error}</div> : null}

      <div role="status" className="visually-hidden">
        {statusMsg}
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-wrapper"
      >
        <table className="data-table">
          <caption id={captionId}>
            Registered Blood Donors ({filteredAndSorted.length})
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={sortCol === 'name' ? sortDir : undefined}>
                <button type="button" className="sort-btn" onClick={() => handleSort('name', 'Donor')}>
                  <span>Donor</span>
                  <ArrowUpDown size={14} className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={sortCol === 'blood_type' ? sortDir : undefined}>
                <button type="button" className="sort-btn" onClick={() => handleSort('blood_type', 'Blood Group')}>
                  <span>Blood</span>
                  <ArrowUpDown size={14} className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={sortCol === 'city' ? sortDir : undefined}>
                <button type="button" className="sort-btn" onClick={() => handleSort('city', 'City')}>
                  <span>City</span>
                  <ArrowUpDown size={14} className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={sortCol === 'hemoglobin' ? sortDir : undefined}>
                <button type="button" className="sort-btn" onClick={() => handleSort('hemoglobin', 'Hemoglobin')}>
                  <span>Hb (g/dL)</span>
                  <ArrowUpDown size={14} className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={sortCol === 'total_donations' ? sortDir : undefined}>
                <button type="button" className="sort-btn" onClick={() => handleSort('total_donations', 'Donations')}>
                  <span>Donations</span>
                  <ArrowUpDown size={14} className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col">Eligibility</th>
              {user?.role === 'admin' ? <th scope="col">Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {filteredAndSorted.map((d) => (
              <tr key={d.id}>
                <th scope="row">
                  <div style={{ fontWeight: 700 }}>{d.name}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                    {d.phone}
                  </div>
                </th>
                <td data-label="Blood">
                  <span className="blood-type-pill">{d.blood_type}</span>
                </td>
                <td data-label="City">{d.city}</td>
                <td data-label="Hemoglobin" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {d.hemoglobin}
                </td>
                <td data-label="Donations" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {d.total_donations}
                </td>
                <td data-label="Eligibility">
                  <StatusBadge label={d.eligible && d.cooldownCleared ? 'Eligible' : 'Ineligible'} />
                </td>
                {user?.role === 'admin' ? (
                  <td data-label="Actions">
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        title={d.eligible ? 'Mark Deferred' : 'Mark Eligible'}
                        onClick={() => toggleEligible(d)}
                      >
                        {d.eligible ? <UserX size={14} aria-hidden="true" /> : <UserCheck size={14} aria-hidden="true" />}
                        <span>{d.eligible ? 'Defer' : 'Approve'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        aria-label={`Remove ${d.name}`}
                        onClick={() => removeDonor(d)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ModalDialog open={addOpen} onClose={() => setAddOpen(false)} title="Register New Blood Donor">
        <form className="form-stack" onSubmit={handleAdd}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="new-donor-name">Full name</label>
              <input
                id="new-donor-name"
                type="text"
                className="input"
                autoComplete="name"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="new-donor-blood">Blood group</label>
              <select
                id="new-donor-blood"
                className="select"
                value={bloodType}
                onChange={(e) => setBloodType(e.target.value)}
              >
                {BLOOD_TYPES.map((bt) => (
                  <option key={bt} value={bt}>{bt}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="new-donor-city">City</label>
              <input
                id="new-donor-city"
                type="text"
                className="input"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="new-donor-phone">Phone</label>
              <input
                id="new-donor-phone"
                type="tel"
                className="input"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="new-donor-email">Email (optional)</label>
              <input
                id="new-donor-email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="new-donor-hb">Hemoglobin (g/dL)</label>
              <input
                id="new-donor-hb"
                type="number"
                step="0.1"
                min="8"
                max="20"
                className="input"
                required
                value={hemoglobin}
                onChange={(e) => setHemoglobin(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <button type="button" className="btn" onClick={() => setAddOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Add Donor'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
