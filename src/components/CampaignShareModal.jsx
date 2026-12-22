import { useEffect, useMemo, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Check,
  Copy,
  Download,
  FileImage,
  MessageSquareShare,
  RotateCcw,
  Send,
} from 'lucide-react';
import ModalDialog from './ModalDialog';

const POSTER_WIDTH = 1240;
const POSTER_HEIGHT = 1754;

const TEMPLATES = [
  {
    id: 'crimson',
    name: 'Crimson Impact',
    desc: 'Bold medical-charity gradient',
    swatch: ['#be123c', '#881337', '#fff1f2'],
  },
  {
    id: 'clinical',
    name: 'Clean Clinical',
    desc: 'Crisp editorial white & red',
    swatch: ['#ffffff', '#e11d48', '#0f172a'],
  },
  {
    id: 'midnight',
    name: 'Midnight Hero',
    desc: 'Dark slate with rose glow',
    swatch: ['#0f172a', '#fb7185', '#1e293b'],
  },
  {
    id: 'warm',
    name: 'Warm Community',
    desc: 'Welcoming cream & terracotta',
    swatch: ['#fffbeb', '#c2410c', '#7c2d12'],
  },
];

function formatDisplayDate(rawDate) {
  if (!rawDate) return 'Date TBA';
  const parsed = new Date(`${rawDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return rawDate;
  return parsed.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function buildCampaignMessage(campaign, format, { timings, contact, tagline }) {
  if (!campaign) return '';
  const dateStr = formatDisplayDate(campaign.event_date);
  const progress = `${campaign.collected_units ?? 0}/${campaign.target_units} units`;

  if (format === 'story') {
    return [
      `🩸 *${campaign.name.toUpperCase()}* 🩸`,
      `${tagline}`,
      ``,
      `📅 ${dateStr} | ⏰ ${timings}`,
      `📍 ${campaign.location}`,
      `🏥 By ${campaign.organizer}`,
      ``,
      `15 minutes of your time can save up to 3 lives! ❤️`,
      `📞 Info: ${contact}`,
      ``,
      `#DonateBlood #SaveLives #BloodDonationDrive #BeAHero`,
    ].join('\n');
  }

  if (format === 'formal') {
    return [
      `INVITATION: ${campaign.name}`,
      ``,
      `${tagline}`,
      ``,
      `Event Details:`,
      `- Date: ${dateStr}`,
      `- Timings: ${timings}`,
      `- Venue: ${campaign.location}`,
      `- Organizer: ${campaign.organizer}`,
      `- Collection Target: ${campaign.target_units} units (Current: ${progress})`,
      ``,
      `Eligible donors (18–65 yrs, 50kg+, healthy) are warmly invited to participate and support our community blood supply.`,
      `For queries or group registrations, contact: ${contact}`,
    ].join('\n');
  }

  // Default: WhatsApp
  return [
    `🩸 *${campaign.name}* 🩸`,
    `_${tagline}_`,
    ``,
    `📅 *Date:* ${dateStr}`,
    `⏰ *Timings:* ${timings}`,
    `📍 *Location:* ${campaign.location}`,
    `🏥 *Organized by:* ${campaign.organizer}`,
    `🎯 *Goal:* ${campaign.target_units} units (${progress} collected)`,
    ``,
    `Your single donation can save up to *3 lives*. Please share this with friends & family!`,
    `📞 *Helpline:* ${contact}`,
  ].join('\n');
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });

  return lines.length * lineHeight;
}

function drawBloodDrop(ctx, cx, cy, size, fill, accent) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.bezierCurveTo(
    cx + size * 0.9,
    cy - size * 0.1,
    cx + size * 0.85,
    cy + size * 0.85,
    cx,
    cy + size
  );
  ctx.bezierCurveTo(
    cx - size * 0.85,
    cy + size * 0.85,
    cx - size * 0.9,
    cy - size * 0.1,
    cx,
    cy - size
  );
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  // Inner medical cross
  const arm = size * 0.34;
  const thick = size * 0.12;
  ctx.fillStyle = accent;
  roundRectPath(ctx, cx - thick / 2, cy + size * 0.05 - arm / 2, thick, arm, 4);
  ctx.fill();
  roundRectPath(ctx, cx - arm / 2, cy + size * 0.05 - thick / 2, arm, thick, 4);
  ctx.fill();
  ctx.restore();
}

function getTheme(templateId) {
  switch (templateId) {
    case 'clinical':
      return {
        bg: '#f8fafc',
        headerBg: '#ffffff',
        headerGradientEnd: '#fff1f2',
        accent: '#e11d48',
        accentSoft: '#ffe4e6',
        textOnHeader: '#0f172a',
        mutedOnHeader: '#475569',
        cardBg: '#ffffff',
        cardBorder: '#e2e8f0',
        textPrimary: '#0f172a',
        textMuted: '#475569',
        ctaBg: '#0f172a',
        ctaText: '#ffffff',
        footerBg: '#f1f5f9',
        dropFill: '#e11d48',
        dropCross: '#ffffff',
        topStripe: '#e11d48',
      };
    case 'midnight':
      return {
        bg: '#090d16',
        headerBg: '#0f172a',
        headerGradientEnd: '#1e1b4b',
        accent: '#fb7185',
        accentSoft: 'rgba(251, 113, 133, 0.16)',
        textOnHeader: '#f8fafc',
        mutedOnHeader: '#cbd5e1',
        cardBg: '#111827',
        cardBorder: '#263248',
        textPrimary: '#f1f5f9',
        textMuted: '#94a3b8',
        ctaBg: '#e11d48',
        ctaText: '#ffffff',
        footerBg: '#0f172a',
        dropFill: '#fb7185',
        dropCross: '#0f172a',
        topStripe: '#fb7185',
      };
    case 'warm':
      return {
        bg: '#fffbeb',
        headerBg: '#9a3412',
        headerGradientEnd: '#c2410c',
        accent: '#c2410c',
        accentSoft: '#ffedd5',
        textOnHeader: '#ffffff',
        mutedOnHeader: '#fed7aa',
        cardBg: '#ffffff',
        cardBorder: '#fed7aa',
        textPrimary: '#431407',
        textMuted: '#7c2d12',
        ctaBg: '#7c2d12',
        ctaText: '#fffbeb',
        footerBg: '#fef3c7',
        dropFill: '#ffffff',
        dropCross: '#c2410c',
        topStripe: '#f59e0b',
      };
    case 'crimson':
    default:
      return {
        bg: '#fff1f2',
        headerBg: '#9f1239',
        headerGradientEnd: '#e11d48',
        accent: '#be123c',
        accentSoft: '#ffe4e6',
        textOnHeader: '#ffffff',
        mutedOnHeader: '#ffe4e6',
        cardBg: '#ffffff',
        cardBorder: '#fecdd3',
        textPrimary: '#0f172a',
        textMuted: '#475569',
        ctaBg: '#9f1239',
        ctaText: '#ffffff',
        footerBg: '#ffe4e6',
        dropFill: '#ffffff',
        dropCross: '#be123c',
        topStripe: '#fb7185',
      };
  }
}

function drawPosterToCanvas(canvas, campaign, templateId, details) {
  if (!canvas || !campaign) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;

  const t = getTheme(templateId);
  const pad = 76;
  const contentW = POSTER_WIDTH - pad * 2;

  // Background
  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

  // Header block
  const headerH = 620;
  const grad = ctx.createLinearGradient(0, 0, POSTER_WIDTH, headerH);
  grad.addColorStop(0, t.headerBg);
  grad.addColorStop(1, t.headerGradientEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, POSTER_WIDTH, headerH);

  // Top accent bar
  ctx.fillStyle = t.topStripe;
  ctx.fillRect(0, 0, POSTER_WIDTH, 16);

  // Decorative subtle circles in header
  ctx.save();
  ctx.globalAlpha = templateId === 'clinical' ? 0.08 : 0.12;
  ctx.fillStyle = templateId === 'clinical' ? t.accent : '#ffffff';
  ctx.beginPath();
  ctx.arc(POSTER_WIDTH - 120, 140, 210, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(POSTER_WIDTH - 240, 420, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Blood drop emblem
  drawBloodDrop(ctx, POSTER_WIDTH - 165, 195, 78, t.dropFill, t.dropCross);

  // Top pill: BLOOD DONATION DRIVE + status
  ctx.font = '700 24px "Inter", "Segoe UI", sans-serif';
  const badgeText = `BLOOD DONATION DRIVE  •  ${String(campaign.status || 'UPCOMING').toUpperCase()}`;
  const badgeW = ctx.measureText(badgeText).width + 52;
  roundRectPath(ctx, pad, 76, badgeW, 52, 26);
  ctx.fillStyle = templateId === 'clinical' ? t.accentSoft : 'rgba(255,255,255,0.18)';
  ctx.fill();
  ctx.fillStyle = templateId === 'clinical' ? t.accent : '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, pad + 26, 102);

  // Campaign Title
  ctx.textBaseline = 'top';
  ctx.fillStyle = t.textOnHeader;
  ctx.font = '800 68px "Inter", "Segoe UI", sans-serif';
  const titleUsedH = drawWrappedText(ctx, campaign.name, pad, 175, contentW - 180, 82, 3);

  // Tagline
  ctx.fillStyle = t.mutedOnHeader;
  ctx.font = '500 32px "Inter", "Segoe UI", sans-serif';
  drawWrappedText(
    ctx,
    details.tagline,
    pad,
    175 + titleUsedH + 26,
    contentW - 120,
    44,
    2
  );

  // Organizer chip at bottom of header
  ctx.font = '600 26px "Inter", "Segoe UI", sans-serif';
  ctx.fillStyle = t.mutedOnHeader;
  ctx.fillText(`Organized by ${campaign.organizer}`, pad, headerH - 74);

  // Main Details Card overlapping header slightly
  const cardY = headerH - 28;
  const cardH = 690;
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, pad, cardY, contentW, cardH, 28);
  ctx.fillStyle = t.cardBg;
  ctx.fill();
  ctx.restore();

  roundRectPath(ctx, pad, cardY, contentW, cardH, 28);
  ctx.lineWidth = 3;
  ctx.strokeStyle = t.cardBorder;
  ctx.stroke();

  // 2x2 Info Grid inside Main Card
  const innerPad = 56;
  const colW = (contentW - innerPad * 3) / 2;
  const rowH = 260;

  const infoItems = [
    {
      label: 'EVENT DATE',
      value: formatDisplayDate(campaign.event_date),
      sub: 'Mark your calendar',
    },
    {
      label: 'TIMINGS',
      value: details.timings || '9:00 AM – 4:00 PM',
      sub: 'Walk-ins welcome',
    },
    {
      label: 'VENUE / LOCATION',
      value: campaign.location || 'Regional Center',
      sub: 'Donation Camp Site',
    },
    {
      label: 'COLLECTION GOAL',
      value: `${campaign.target_units} Units`,
      sub: `${campaign.collected_units ?? 0} units collected • ${campaign.registrations_count ?? 0} RSVPs`,
    },
  ];

  infoItems.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const ix = pad + innerPad + col * (colW + innerPad);
    const iy = cardY + innerPad + row * (rowH + 36);

    // Subtle inner tile
    roundRectPath(ctx, ix, iy, colW, rowH, 20);
    ctx.fillStyle = t.accentSoft;
    ctx.fill();

    // Accent left strip
    roundRectPath(ctx, ix, iy + 28, 10, rowH - 56, 5);
    ctx.fillStyle = t.accent;
    ctx.fill();

    // Label
    ctx.fillStyle = t.accent;
    ctx.font = '700 22px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(item.label, ix + 34, iy + 34);

    // Value
    ctx.fillStyle = t.textPrimary;
    ctx.font = '800 38px "Inter", "Segoe UI", sans-serif';
    drawWrappedText(ctx, item.value, ix + 34, iy + 80, colW - 54, 46, 2);

    // Subtext
    ctx.fillStyle = t.textMuted;
    ctx.font = '500 23px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(item.sub, ix + 34, iy + rowH - 54);
  });

  // CTA Banner
  const ctaY = cardY + cardH + 44;
  const ctaH = 190;
  roundRectPath(ctx, pad, ctaY, contentW, ctaH, 24);
  ctx.fillStyle = t.ctaBg;
  ctx.fill();

  ctx.fillStyle = t.ctaText;
  ctx.font = '800 38px "Inter", "Segoe UI", sans-serif';
  ctx.fillText('BE SOMEONE’S LIFELINE TODAY', pad + 48, ctaY + 42);

  ctx.font = '500 28px "Inter", "Segoe UI", sans-serif';
  ctx.globalAlpha = 0.92;
  ctx.fillText(`Helpline & Group Registration: ${details.contact}`, pad + 48, ctaY + 105);
  ctx.globalAlpha = 1;

  // Footer Eligibility Strip
  const footerH = 130;
  const footerY = POSTER_HEIGHT - footerH;
  ctx.fillStyle = t.footerBg;
  ctx.fillRect(0, footerY, POSTER_WIDTH, footerH);

  ctx.fillStyle = t.textPrimary;
  ctx.font = '700 24px "Inter", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'ELIGIBILITY:  Age 18–65 yrs   •   Weight 50 kg+   •   Healthy & Hydrated   •   15 Mins Saves 3 Lives',
    POSTER_WIDTH / 2,
    footerY + 48
  );
  ctx.textAlign = 'left';
}

export default function CampaignShareModal({ campaign, open, onClose }) {
  const [activeTab, setActiveTab] = useState('message');
  const [msgFormat, setMsgFormat] = useState('whatsapp');
  const [templateId, setTemplateId] = useState('crimson');
  const [timings, setTimings] = useState('9:00 AM – 4:00 PM');
  const [contact, setContact] = useState('1800-120-BLOOD');
  const [tagline, setTagline] = useState('Every drop counts. One donation can save up to 3 lives.');
  const [editedText, setEditedText] = useState(null);
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef(null);

  const generatedMessage = useMemo(
    () => buildCampaignMessage(campaign, msgFormat, { timings, contact, tagline }),
    [campaign, msgFormat, timings, contact, tagline]
  );

  const displayMessage = editedText ?? generatedMessage;

  // Redraw poster canvas whenever poster tab is visible or inputs change
  useEffect(() => {
    if (!open || activeTab !== 'poster' || !campaign) return;
    drawPosterToCanvas(canvasRef.current, campaign, templateId, {
      timings,
      contact,
      tagline,
    });
  }, [open, activeTab, campaign, templateId, timings, contact, tagline]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(displayMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard API is unavailable
    }
  }

  function handleDownloadPdf() {
    const canvas = canvasRef.current;
    if (!canvas || !campaign) return;
    drawPosterToCanvas(canvas, campaign, templateId, {
      timings,
      contact,
      tagline,
    });
    const imgData = canvas.toDataURL('image/png', 1.0);
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });
    pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
    const slug = campaign.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    pdf.save(`${slug || 'blood-campaign'}-poster.pdf`);
  }

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(displayMessage)}`;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={campaign ? `Share & Poster: ${campaign.name}` : 'Share & Poster'}
      className="modal-dialog-wide"
    >
      <div className="share-tabs" role="tablist" aria-label="Campaign promotion tools">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'message'}
          className={`share-tab ${activeTab === 'message' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('message')}
        >
          <MessageSquareShare size={16} aria-hidden="true" />
          <span>WhatsApp &amp; Stories</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'poster'}
          className={`share-tab ${activeTab === 'poster' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('poster')}
        >
          <FileImage size={16} aria-hidden="true" />
          <span>Poster Studio (PDF)</span>
        </button>
      </div>

      {/* Shared optional customization strip */}
      <div className="share-meta-grid">
        <div className="field">
          <label htmlFor="share-timings">Camp Timings</label>
          <input
            id="share-timings"
            type="text"
            className="input"
            value={timings}
            onChange={(e) => setTimings(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="share-contact">Helpline / Contact</label>
          <input
            id="share-contact"
            type="text"
            className="input"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
          />
        </div>
        <div className="field share-meta-tagline">
          <label htmlFor="share-tagline">Tagline</label>
          <input
            id="share-tagline"
            type="text"
            className="input"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
          />
        </div>
      </div>

      {activeTab === 'message' ? (
        <div className="share-panel">
          <div className="format-pills" role="group" aria-label="Message format">
            {[
              { id: 'whatsapp', label: 'WhatsApp Message' },
              { id: 'story', label: 'Instagram / FB Story' },
              { id: 'formal', label: 'Community Notice' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`btn btn-sm ${msgFormat === f.id ? 'btn-primary' : ''}`}
                onClick={() => {
                  setMsgFormat(f.id);
                  setEditedText(null);
                  setCopied(false);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="share-msg-box">Generated Message (editable)</label>
              {editedText !== null ? (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setEditedText(null)}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Reset</span>
                </button>
              ) : null}
            </div>
            <textarea
              id="share-msg-box"
              className="textarea share-textarea"
              rows={11}
              value={displayMessage}
              onChange={(e) => setEditedText(e.target.value)}
            />
          </div>

          <div className="share-actions">
            <button type="button" className="btn btn-primary" onClick={handleCopy}>
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              <span>{copied ? 'Copied to Clipboard!' : 'Copy Message'}</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn"
            >
              <Send size={16} aria-hidden="true" />
              <span>Share on WhatsApp</span>
            </a>
          </div>
        </div>
      ) : (
        <div className="poster-studio">
          <div className="poster-sidebar">
            <div className="poster-section-label">Choose Poster Template</div>
            <div className="template-grid">
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className={`template-card ${templateId === tpl.id ? 'is-selected' : ''}`}
                  onClick={() => setTemplateId(tpl.id)}
                >
                  <div className="template-swatches" aria-hidden="true">
                    {tpl.swatch.map((hex) => (
                      <span key={hex} style={{ backgroundColor: hex }} />
                    ))}
                  </div>
                  <div className="template-name">{tpl.name}</div>
                  <div className="template-desc">{tpl.desc}</div>
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', marginTop: '0.5rem' }}
              onClick={handleDownloadPdf}
            >
              <Download size={17} aria-hidden="true" />
              <span>Download Poster (PDF)</span>
            </button>
          </div>

          <div className="poster-preview-wrap">
            <canvas
              ref={canvasRef}
              className="poster-canvas"
              aria-label="Generated blood donation campaign poster preview"
            />
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
