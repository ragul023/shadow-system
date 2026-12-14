import React from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowRight, Shield } from 'lucide-react';
import { bleachRank } from '../../config/bleachTheme.js';
import { progressionRewardAssets } from '../../config/progressionRewards.js';

function percentage(value, target) {
  if (Number(target) <= 0) return 100;
  return Math.max(0, Math.min(100, (Number(value || 0) / Number(target)) * 100));
}

export function NextFormPreview({ data }) {
  const hunter = data?.hunter;
  const next = data?.nextRank;
  if (!hunter || !next) return null;

  const rank = bleachRank(next.code, next.name, next.title);
  const icon = progressionRewardAssets(next.code).icon;
  const requirements = [
    ['Level', hunter.level, next.min_level],
    ['Spiritual attributes', hunter.totalStats, next.min_total_stats],
    ['Milestones', hunter.total_milestones_completed, next.min_milestones],
    ['Bosses defeated', hunter.total_bosses_defeated, next.min_bosses],
    ['Longest streak', hunter.longest_streak, next.min_streak],
  ].filter(([, , target]) => Number(target) > 0);
  const eligible = Boolean(next.claimable) || requirements.every(([, current, target]) => Number(current || 0) >= Number(target));
  const progress = eligible ? 100 : requirements.length
    ? Math.min(...requirements.map(([, current, target]) => percentage(current, target)))
    : 100;

  return (
    <motion.section
      className="next-form-preview"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      aria-labelledby="next-form-title"
    >
      <div className="next-form-preview__heading">
        <div className="next-form-preview__identity">
          {icon ? <img src={icon} alt="" /> : <Shield aria-hidden="true" />}
          <div>
            <span className="system-eyebrow">NEXT RELEASE · {progress.toFixed(0)}% OF THE WAY</span>
            <h2 id="next-form-title">{rank.name}</h2>
          </div>
        </div>
        <Link className="sys-btn sys-btn--ghost" to="/profile">
          {eligible ? 'Claim form' : 'View forms'} <ArrowRight size={15} />
        </Link>
      </div>

      {eligible ? (
        <p className="next-form-preview__ready">All requirements met. Your next form is ready to claim in Soul Reaper Profile.</p>
      ) : (
        <div className="next-form-preview__requirements">
          {requirements.map(([label, current, target]) => {
            const amount = percentage(current, target);
            const display = Number.isInteger(Number(current)) ? Number(current) : Number(current || 0).toFixed(1);
            const goal = Number.isInteger(Number(target)) ? Number(target) : Number(target || 0).toFixed(1);
            return (
              <div className="next-form-preview__requirement" key={label}>
                <div className="next-form-preview__label">
                  <span>{label}</span>
                  <strong>{display} / {goal}</strong>
                </div>
                <div className="next-form-preview__track" role="progressbar" aria-label={`${label} requirement`} aria-valuenow={Math.round(amount)} aria-valuemin={0} aria-valuemax={100}>
                  <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: amount / 100 }} transition={{ duration: 0.7, delay: 0.12 }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.section>
  );
}
