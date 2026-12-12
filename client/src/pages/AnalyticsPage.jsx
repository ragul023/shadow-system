import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, FileText } from 'lucide-react';
import { api } from '../services/apiClient.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import {
  AnimatedNumber,
  DecryptedText,
  ScrollReveal,
  SpotlightCard,
} from '../components/fx/index.js';

export function AnalyticsPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/analytics/overview').then(setData).catch(() => {});
  }, []);

  const report = data?.report;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <ScrollReveal preset="scaleIn">
        <SpotlightCard variant="glow" beam>
          <div className="system-eyebrow">
            <DecryptedText text="System Telemetry" />
          </div>
          <h1 className="system-title" style={{ margin: 0, fontSize: '1.45rem' }}>
            Spiritual Pressure &amp; Training Reports
          </h1>
        </SpotlightCard>
      </ScrollReveal>

      {report && (
        <ScrollReveal preset="fadeUp" delay={0.05}>
          <SpotlightCard variant="gold" beam>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <FileText size={18} color="var(--gold)" />
              <h2 className="system-title" style={{ margin: 0, fontSize: '1.1rem', color: 'var(--gold)' }}>
                {report.period}
              </h2>
            </div>
            <div className="grid-3" style={{ marginBottom: '12px' }}>
              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>30-DAY XP EARNED</div>
                <div className="system-title" style={{ fontSize: '1.4rem' }}>
                  <AnimatedNumber value={report.totalXpEarned} suffix=" XP" />
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>ACTIVE DAYS</div>
                <div className="system-title" style={{ fontSize: '1.4rem' }}>
                  <AnimatedNumber value={report.activeDays} suffix=" / 30" />
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>STRONGEST DOMAIN</div>
                <div className="system-title" style={{ fontSize: '1.15rem', color: 'var(--success)' }}>
                  {report.strongestCategory}
                </div>
              </div>
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
              {report.recommendations.map((rec, i) => (
                <li key={i} style={{ marginBottom: '4px' }}>{rec}</li>
              ))}
            </ul>
          </SpotlightCard>
        </ScrollReveal>
      )}

      <div className="grid-2">
        <HoloPanel>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <BarChart3 size={17} color="var(--holo-blue)" />
            <h3 className="system-title" style={{ margin: 0, fontSize: '1.05rem' }}>
              Daily XP Trajectory (30 Days)
            </h3>
          </div>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.dailyXp || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(146,154,181,0.15)" />
                <XAxis dataKey="day" tick={{ fill: '#929AB5', fontSize: 11 }} />
                <YAxis tick={{ fill: '#929AB5', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--holo-blue)', borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)' }} />
                <Area type="monotone" dataKey="xp" stroke="var(--holo-blue)" fill="rgba(225,6,0,0.08)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </HoloPanel>

        <HoloPanel>
          <h3 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.05rem' }}>
            Life Category Completion Balance
          </h3>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.categoryBalance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                <XAxis dataKey="name" tick={{ fill: 'rgba(255,255,255,0.65)', fontSize: 10 }} />
                <YAxis tick={{ fill: 'rgba(255,255,255,0.65)', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--holo-blue)', borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)' }} />
                <Bar dataKey="completed" fill="var(--holo-blue)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pending" fill="rgba(255,255,255,0.3)" radius={[0, 0, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </HoloPanel>
      </div>

      <HoloPanel>
        <h3 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.05rem' }}>
          Immutable XP Transaction Ledger
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '300px', overflowY: 'auto' }}>
          {(data?.recentTransactions || []).map((tx) => (
            <div
              key={tx.id}
              style={{
                padding: '9px 12px',
                borderRadius: '8px',
                background: 'rgba(255,255,255,0.88)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                fontSize: '0.82rem',
              }}
            >
              <div>
                <strong>{tx.reason}</strong>
                <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                  {tx.source_type} • {new Date(tx.created_at).toLocaleString()}
                </div>
              </div>
              <span className="sys-badge sys-badge--gold">+{tx.amount} XP</span>
            </div>
          ))}
        </div>
      </HoloPanel>
    </div>
  );
}
