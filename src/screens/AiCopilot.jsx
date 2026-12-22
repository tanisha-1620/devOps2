import { useEffect, useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import StatusBadge from '../components/StatusBadge';

const INITIAL_PROMPTS = [
  'Give me a live operations briefing',
  'Which blood groups are critically low right now?',
  'Check compatibility & stock to fulfill O- requests',
  'Show units at expiry risk for FIFO dispatch',
  'Draft an urgent donor outreach message for Pune',
];

export default function AiCopilot({ user }) {
  const [messages, setMessages] = useState([
    {
      role: 'ai',
      mode: 'local-clinical-ai',
      text: `Hello ${user?.name || ''}. I am HemoCore Clinical AI, connected directly to your MySQL blood bank database. Ask me about stock risks, ABO/Rh cross-matching, FIFO expiry alerts, or donor outreach drafts.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [riskReport, setRiskReport] = useState(null);

  useEffect(() => {
    apiFetch('/api/ai/risk')
      .then(setRiskReport)
      .catch(() => {});
  }, []);

  async function sendPrompt(text) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setSending(true);
    try {
      const res = await apiFetch('/api/ai/copilot', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed }),
      });
      setMessages((prev) => [
        ...prev,
        { role: 'ai', mode: res.mode, text: res.reply },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'ai', mode: 'error', text: `AI request error: ${err.message}` },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      <section className="card ai-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h2 className="card-title">
            <Bot size={19} style={{ color: '#818cf8' }} aria-hidden="true" />
            <span>HemoCore Clinical AI Copilot</span>
          </h2>
          <span className="badge badge-info">
            <Sparkles size={12} aria-hidden="true" />
            <span>MySQL-Grounded</span>
          </span>
        </div>

        <div className="prompt-chips">
          {INITIAL_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              className="btn btn-sm"
              onClick={() => sendPrompt(p)}
              disabled={sending}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="chat-stream" aria-live="polite">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`chat-msg ${m.role === 'user' ? 'chat-msg-user' : 'chat-msg-ai'}`}
            >
              {m.role === 'ai' && m.mode ? (
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.25rem', fontWeight: 700 }}>
                  Engine: {m.mode}
                </div>
              ) : null}
              {m.text}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          style={{ display: 'flex', gap: '0.6rem' }}
        >
          <label htmlFor="ai-chat-input" className="visually-hidden">Ask HemoCore AI</label>
          <input
            id="ai-chat-input"
            type="text"
            className="input"
            placeholder="Ask about shortages, O- compatibility, or donor outreach..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.nativeEvent.isComposing) {
                e.preventDefault();
              }
            }}
          />
          <button type="submit" className="btn btn-ai" disabled={sending || !input.trim()}>
            <Send size={16} aria-hidden="true" />
            <span>{sending ? 'Thinking...' : 'Ask'}</span>
          </button>
        </form>
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h2 className="card-title">Live AI Shortage Risk Matrix</h2>
          {riskReport ? (
            <span className="badge badge-info">
              Readiness {riskReport.summary.readinessIndex}/100
            </span>
          ) : null}
        </div>

        {!riskReport ? (
          <p style={{ color: 'var(--text-muted)' }}>Computing real-time MySQL risk scores...</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {riskReport.bloodAnalysis.map((b) => (
              <div
                key={b.blood_type}
                style={{
                  padding: '0.65rem 0.8rem',
                  borderRadius: '10px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.3rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="blood-type-pill">{b.blood_type}</span>
                    <strong>{b.units}u</strong>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      ({b.daysOfSupply}d supply · risk {b.riskScore}/100)
                    </span>
                  </div>
                  <StatusBadge label={b.riskLevel} />
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {b.recommendation}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
