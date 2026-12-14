import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/apiClient.js';
import { AchievementReveal } from './AchievementReveal.jsx';

export function AchievementUnlockLayer() {
  const [pending, setPending] = useState([]);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState('');

  const loadPending = useCallback(async () => {
    try {
      const rows = await api.get('/achievements/pending');
      setPending(Array.isArray(rows) ? rows : []);
    } catch { /* the app may be offline or still starting */ }
  }, []);

  useEffect(() => {
    void loadPending();
    const timer = window.setInterval(loadPending, 15000);
    const onFocus = () => void loadPending();
    window.addEventListener('focus', onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [loadPending]);

  const claim = async () => {
    if (!pending[0]) return;
    setClaiming(true); setError('');
    try {
      await api.post(`/achievements/${pending[0].id}/claim`, {});
      setPending((current) => current.slice(1));
      window.dispatchEvent(new Event('achievements-updated'));
      void loadPending();
    } catch (err) { setError(err.message || 'Could not claim this achievement.'); }
    finally { setClaiming(false); }
  };

  return <AchievementReveal achievement={pending[0]} onClaim={claim} claiming={claiming} error={error} />;
}
