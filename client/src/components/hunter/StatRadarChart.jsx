import React from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { STAT_META } from '../../config/constants.js';

export function StatRadarChart({ stats = {}, height = 270 }) {
  const data = STAT_META.map((m) => ({
    stat: m.abbr,
    fullName: `${m.label} (${m.meaning})`,
    value: Number(stats[m.key] || 10),
  }));

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="72%" data={data}>
          <PolarGrid stroke="rgba(17, 17, 17, 0.16)" />
          <PolarAngleAxis
            dataKey="stat"
            tick={{ fill: '#151515', fontSize: 11, fontWeight: 600 }}
          />
          <PolarRadiusAxis
            tick={{ fill: 'rgba(21,21,21,0.5)', fontSize: 10 }}
            axisLine={false}
          />
          <Radar
            name="Spiritual Attributes"
            dataKey="value"
            stroke="var(--holo-blue)"
            strokeWidth={2}
            fill="var(--holo-blue)"
            fillOpacity={0.18}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--holo-blue)',
              borderRadius: 'var(--radius-sm)',
              color: '#ffffff',
              fontSize: '0.82rem',
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
