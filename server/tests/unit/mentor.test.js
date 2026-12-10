import assert from 'node:assert/strict';
import test from 'node:test';
import { runDeterministicMentor } from '../../src/modules/ai/aiProvider.js';

test('runDeterministicMentor works without API key and proposes structured quests', () => {
  const res = runDeterministicMentor({
    mode: 'planner',
    prompt: 'Master PostgreSQL indexing and query tuning',
    context: {
      hunter: { level: 4, current_streak: 3, overall_power: 1450 },
      stats: {
        strength: 12,
        intelligence: 16,
        discipline: 11,
        agility: 12,
        vitality: 10,
        wisdom: 14,
        focus: 13,
        creativity: 12,
      },
      neglectedCategories: ['Finance & Wealth'],
      overdueCount: 0,
      activeQuestCount: 3,
    },
  });

  assert.equal(res.provider, 'deterministic');
  assert.ok(res.reply.includes('SYSTEM PLANNER'));
  assert.equal(res.suggestedActions.length, 2);
  assert.equal(res.suggestedActions[0].type, 'create_quest');
});
