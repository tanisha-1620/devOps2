import { useEffect, useState } from 'react';
import { CalendarHeart, CheckCircle2, MapPin, Plus, Share2, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import CampaignShareModal from '../components/CampaignShareModal';
import ModalDialog from '../components/ModalDialog';
import StatusBadge from '../components/StatusBadge';
import '../styles/campaigns.css';

export default function Campaigns({ user }) {
  const [campaigns, setCampaigns] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [shareCampaign, setShareCampaign] = useState(null);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('Pune');
  const [eventDate, setEventDate] = useState('');
  const [targetUnits, setTargetUnits] = useState(80);
  const [organizer, setOrganizer] = useState('HemoCore Clinical Network');
  const [status, setStatus] = useState('Upcoming');
  const [saving, setSaving] = useState(false);

  async function loadCampaigns() {
    try {
      const data = await apiFetch('/api/campaigns');
      setCampaigns(data.campaigns);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadCampaigns();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          name,
          location,
          event_date: eventDate,
          target_units: Number(targetUnits),
          organizer,
          status,
        }),
      });
      setAddOpen(false);
      setName('');
      setNotice('New blood drive campaign saved to MySQL.');
      await loadCampaigns();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleRsvp(camp) {
    setError('');
    setNotice('');
    try {
      if (camp.is_registered) {
        await apiFetch(`/api/campaigns/${camp.id}/register`, { method: 'DELETE' });
        setNotice(`Cancelled registration for ${camp.name}.`);
      } else {
        await apiFetch(`/api/campaigns/${camp.id}/register`, { method: 'POST' });
        setNotice(`Confirmed RSVP for ${camp.name}!`);
      }
      await loadCampaigns();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h2 className="card-title">
            <CalendarHeart size={18} style={{ color: 'var(--brand)' }} aria-hidden="true" />
            <span>Community Blood Drives &amp; Campaigns</span>
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            RSVP for upcoming camps or launch regional collection drives.
          </p>
        </div>

        {user?.role === 'admin' ? (
          <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
            <Plus size={17} aria-hidden="true" />
            <span>Launch Campaign</span>
          </button>
        ) : null}
      </div>

      {error ? <div className="alert-banner alert-error" role="alert">{error}</div> : null}
      {notice ? <div className="alert-banner alert-success" role="status">{notice}</div> : null}

      <div className="grid-2">
        {campaigns.map((c) => {
          const pct = Math.min(100, Math.round((c.collected_units / Math.max(1, c.target_units)) * 100));
          return (
            <article key={c.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{c.name}</h3>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                    {c.organizer}
                  </div>
                </div>
                <StatusBadge label={c.status} />
              </div>

              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <MapPin size={14} aria-hidden="true" />
                  {c.location}
                </span>
                <span>Date: <strong style={{ color: 'var(--text-primary)' }}>{c.event_date}</strong></span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Users size={14} aria-hidden="true" />
                  {c.registrations_count} RSVPs
                </span>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.3rem' }}>
                  <span>Units collected</span>
                  <strong>{c.collected_units} / {c.target_units}u ({pct}%)</strong>
                </div>
                <div className="meter-track">
                  <div className="meter-fill meter-optimal" style={{ inlineSize: `${pct}%` }} />
                </div>
              </div>

              <div style={{ marginTop: 'auto', paddingTop: '0.25rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {c.status !== 'Completed' ? (
                  <button
                    type="button"
                    className={`btn btn-sm ${c.is_registered ? '' : 'btn-primary'}`}
                    onClick={() => toggleRsvp(c)}
                  >
                    {c.is_registered ? (
                      <>
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>Registered (Cancel RSVP)</span>
                      </>
                    ) : (
                      <span>Register as Donor</span>
                    )}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShareCampaign(c)}
                >
                  <Share2 size={14} aria-hidden="true" />
                  <span>Share &amp; Poster</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <ModalDialog open={addOpen} onClose={() => setAddOpen(false)} title="Launch New Blood Drive Campaign">
        <form className="form-stack" onSubmit={handleCreate}>
          <div className="field">
            <label htmlFor="camp-name">Campaign title</label>
            <input
              id="camp-name"
              type="text"
              className="input"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="camp-loc">Location</label>
              <input
                id="camp-loc"
                type="text"
                className="input"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="camp-date">Event date</label>
              <input
                id="camp-date"
                type="date"
                className="input"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
              />
            </div>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="camp-target">Target units</label>
              <input
                id="camp-target"
                type="number"
                min={10}
                className="input"
                required
                value={targetUnits}
                onChange={(e) => setTargetUnits(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="camp-status">Status</label>
              <select
                id="camp-status"
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="Upcoming">Upcoming</option>
                <option value="Active">Active</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="camp-org">Organizer</label>
            <input
              id="camp-org"
              type="text"
              className="input"
              value={organizer}
              onChange={(e) => setOrganizer(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <button type="button" className="btn" onClick={() => setAddOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Creating...' : 'Create Campaign'}
            </button>
          </div>
        </form>
      </ModalDialog>
      <CampaignShareModal
        key={shareCampaign?.id ?? 'none'}
        campaign={shareCampaign}
        open={Boolean(shareCampaign)}
        onClose={() => setShareCampaign(null)}
      />
    </div>
  );
}
