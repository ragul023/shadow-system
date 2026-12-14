import React from 'react';

export function RealmSelect({ regions = [], value = '', onChange, label = 'Soul Realm' }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', color: 'var(--text-secondary)', fontSize: '.78rem' }}>
      {label}
      <select className="sys-select" value={value || ''} onChange={(event) => onChange(event.target.value)}>
        <option value="">No realm assigned</option>
        {regions.map((region) => (
          <option key={region.id} value={region.id}>
            {region.name}{region.is_unlocked ? '' : ` · Locked at rank ${region.required_rank_order}`}
          </option>
        ))}
      </select>
    </label>
  );
}
