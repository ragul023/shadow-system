import React, { useEffect, useState } from 'react';
import { Bot, Check, Send, X } from 'lucide-react';
import { useHunter } from '../context/HunterContext.jsx';
import { api } from '../services/apiClient.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import {
  DecryptedText,
  LottieSystemPulse,
  ScrollReveal,
  ShimmerButton,
  SpotlightCard,
} from '../components/fx/index.js';

export function AiMentorPage() {
  const { pushToast } = useHunter();
  const [status, setStatus] = useState({ provider: 'deterministic', externalAiConfigured: false });
  const [messages, setMessages] = useState([]);
  const [mode, setMode] = useState('mentor');
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);

  const loadAll = async () => {
    const [st, conv] = await Promise.all([
      api.get('/ai/status'),
      api.get('/ai/conversations'),
    ]);
    setStatus(st);
    setMessages(conv.messages || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const sendPrompt = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setSending(true);
    try {
      await api.post('/ai/chat', { mode, prompt });
      setPrompt('');
      await loadAll();
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Mentor Notice', message: err.message });
    } finally {
      setSending(false);
    }
  };

  const approveSuggestions = async (messageId) => {
    const res = await api.post(`/ai/suggestions/${messageId}/approve`, {});
    pushToast({
      tone: 'blue',
      title: 'Proposals Approved',
      message: `${res.createdQuests?.length || 0} quest(s) added to your Quest Board.`,
    });
    await loadAll();
  };

  const dismissSuggestions = async (messageId) => {
    await api.post(`/ai/suggestions/${messageId}/dismiss`, {});
    await loadAll();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <ScrollReveal preset="scaleIn">
        <SpotlightCard variant="glow" beam>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <LottieSystemPulse size={44} />
              <div>
                <div className="system-eyebrow">
                  <DecryptedText text="Tactical Intelligence Module" />
                </div>
                <h1 className="system-title" style={{ margin: 0, fontSize: '1.45rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Bot size={22} color="var(--holo-blue)" /> Soul Reaper Mentor
                </h1>
              </div>
            </div>
            <span className="sys-badge">
              Engine: {status.externalAiConfigured ? status.provider.toUpperCase() : 'DETERMINISTIC LOCAL ENGINE'}
            </span>
          </div>
          <p style={{ margin: '8px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Proposals never alter your quests or stats without explicit approval. Works 100% offline-capable without an external API key.
          </p>
        </SpotlightCard>
      </ScrollReveal>

      <HoloPanel style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'mentor', label: 'Mentor Advice' },
            { id: 'planner', label: 'Campaign Planner' },
            { id: 'quest_generator', label: 'Quest Generator' },
            { id: 'analyst', label: 'Progress Analyst' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              className={`sys-btn ${mode === m.id ? 'sys-btn--primary' : 'sys-btn--ghost'}`}
              onClick={() => setMode(m.id)}
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div style={{ maxHeight: '400px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', paddingRight: '4px' }}>
          {messages.length === 0 && (
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', padding: '16px', textAlign: 'center' }}>
              Ask the Soul Reaper mentor to break down a goal, review your training, or prepare today&apos;s duties.
            </div>
          )}
          {messages.map((msg) => (
            <div
              key={msg.id}
              style={{
                alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '88%',
                padding: '12px 14px',
                borderRadius: '10px',
                background: msg.role === 'user' ? 'rgba(225,6,0,0.08)' : 'rgba(255,255,255,0.88)',
                border: `1px solid ${msg.role === 'user' ? 'var(--electric-blue)' : 'var(--border-subtle)'}`,
              }}
            >
              <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.88rem' }}>{msg.content}</div>
              {msg.suggestion_status === 'pending_approval' && msg.suggested_actions?.length > 0 && (
                <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                  <div className="system-eyebrow" style={{ marginBottom: '6px' }}>
                    Proposed Quests (Approval Required)
                  </div>
                  {msg.suggested_actions.map((act, idx) => (
                    <div key={idx} style={{ fontSize: '0.8rem', marginBottom: '4px', color: 'var(--gold)' }}>
                      • {act.name} ({act.difficulty}, {act.estimatedMinutes}m)
                    </div>
                  ))}
                  <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                    <button type="button" className="sys-btn sys-btn--primary" style={{ padding: '5px 10px', fontSize: '0.76rem' }} onClick={() => approveSuggestions(msg.id)}>
                      <Check size={14} /> Approve &amp; Create Quests
                    </button>
                    <button type="button" className="sys-btn sys-btn--ghost" style={{ padding: '5px 10px', fontSize: '0.76rem' }} onClick={() => dismissSuggestions(msg.id)}>
                      <X size={14} /> Dismiss
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={sendPrompt} style={{ display: 'flex', gap: '10px' }}>
          <input
            className="sys-input"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe a goal or ask for tactical analysis..."
          />
          <button type="submit" className="sys-btn sys-btn--primary" disabled={sending}>
            <Send size={15} /> {sending ? '...' : 'Transmit'}
          </button>
        </form>
      </HoloPanel>
    </div>
  );
}
