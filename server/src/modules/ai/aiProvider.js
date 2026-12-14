import { env } from '../../config/env.js';

/**
 * Generates deterministic, non-AI mentor advice and actionable quest proposals
 * from actual Hunter telemetry when no external AI API key is configured.
 */
export function runDeterministicMentor({ mode, prompt, context }) {
  const { hunter, stats, neglectedCategories, overdueCount, activeQuestCount } = context;

  const statEntries = Object.entries(stats || {}).filter(([k]) =>
    [
      'strength',
      'intelligence',
      'discipline',
      'agility',
      'vitality',
      'wisdom',
      'focus',
      'creativity',
    ].includes(k)
  );
  statEntries.sort((a, b) => Number(a[1]) - Number(b[1]));
  const weakestStat = statEntries[0]?.[0] || 'discipline';
  const strongestStat = statEntries[statEntries.length - 1]?.[0] || 'focus';
  const targetCategory = neglectedCategories[0] || 'Personal Development';

  const suggestedActions = [];
  let reply = '';

  if (mode === 'planner') {
    reply =
      `[SYSTEM PLANNER — OFFLINE ENGINE]\n` +
      `Target Ambition: "${prompt}".\n\n` +
      `Recommended 3-Phase Campaign Structure:\n` +
      `1. Chapter I (Foundation): Establish 3 repeatable weekly actions (30–45m each) targeting ${weakestStat}.\n` +
      `2. Chapter II (Deliberate Mastery): Ship one concrete milestone artifact and track timer-verified focus.\n` +
      `3. Final Boss: Define an objective real-world proof condition before claiming victory.\n\n` +
      `Below are proposed quests ready for your approval.`;

    suggestedActions.push(
      {
        type: 'create_quest',
        name: `Foundation Block: ${prompt.slice(0, 60)}`,
        description: `Complete 45 minutes of structured execution toward: ${prompt}`,
        difficulty: 'normal',
        questType: 'daily_main',
        estimatedMinutes: 45,
        statRewards: { [weakestStat]: 0.5, focus: 0.5 },
      },
      {
        type: 'create_quest',
        name: `Milestone Spec: ${prompt.slice(0, 50)}`,
        description: 'Write measurable completion criteria and break down the next 3 deliverables.',
        difficulty: 'easy',
        questType: 'side',
        estimatedMinutes: 25,
        statRewards: { wisdom: 0.6, discipline: 0.4 },
      }
    );
  } else if (mode === 'quest_generator') {
    const loadDifficulty = overdueCount >= 3 ? 'easy' : 'normal';
    reply =
      `[SYSTEM QUEST GENERATOR — OFFLINE ENGINE]\n` +
      `Calibrated for Level ${hunter?.level || 1} (${hunter?.current_streak || 0}-day streak, ${activeQuestCount} active quests).\n` +
      `Focus Recommendation: Strengthen ${weakestStat} while reinforcing ${targetCategory}.`;

    suggestedActions.push({
      type: 'create_quest',
      name: `${targetCategory}: 30m Focused Execution`,
      description: `Deliberate practice block to advance ${weakestStat} and rebalance ${targetCategory}.`,
      difficulty: loadDifficulty,
      questType: overdueCount >= 3 ? 'recovery' : 'daily_secondary',
      estimatedMinutes: 30,
      statRewards: { [weakestStat]: 0.6, discipline: 0.4 },
    });
  } else {
    reply =
      `[SYSTEM ANALYST & MENTOR]\n` +
      `• Current Power: ${hunter?.overall_power || 100} | Streak: ${hunter?.current_streak || 0} days\n` +
      `• Peak Stat: ${strongestStat} | Growth Opportunity: ${weakestStat}\n` +
      `• Overdue / Recovery Debt: ${overdueCount}\n\n` +
      (overdueCount >= 3
        ? `Advisory: Reduce daily load for 48 hours and clear one small recovery quest first. Consistency beats burnout.`
        : `Advisory: Your pacing is healthy. Protect one uninterrupted deep-work block today and log your timer.`);
  }

  return {
    provider: 'deterministic',
    reply,
    suggestedActions,
  };
}

export async function generateMentorResponse({ mode, prompt, context }) {
  if (!env.aiApiKey || env.aiProvider === 'none') {
    return runDeterministicMentor({ mode, prompt, context });
  }

  const systemPrompt =
    `You are the SHADOW SYSTEM Mentor—strict, calm, tactical, and focused on real-world life progression (never fake grinding). ` +
    `Respond concisely using the Hunter telemetry provided. Include up to 2 actionable quest proposals in JSON if mode is planner or quest_generator.`;

  const userPayload = `Mode: ${mode}\nUser Prompt: ${prompt}\nHunter Context: ${JSON.stringify(context)}`;

  try {
    if (env.aiProvider === 'nvidia') {
      const resp = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.nvidiaApiKey || env.aiApiKey}`,
        },
        body: JSON.stringify({
          model: env.nvidiaModel,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPayload },
          ],
          max_tokens: 1000,
          temperature: 0.5,
          reasoning_effort: 'low',
          stream: false,
        }),
        signal: AbortSignal.timeout(60000),
      });
      if (!resp.ok) throw new Error(`NVIDIA HTTP ${resp.status}`);
      const json = await resp.json();
      const text = json.choices?.[0]?.message?.content || '';
      return { provider: 'nvidia', reply: text, suggestedActions: [] };
    }

    if (env.aiProvider === 'openai') {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.aiApiKey}`,
        },
        body: JSON.stringify({
          model: env.aiModel || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPayload },
          ],
          temperature: 0.5,
        }),
      });
      if (!resp.ok) throw new Error(`OpenAI HTTP ${resp.status}`);
      const json = await resp.json();
      const text = json.choices?.[0]?.message?.content || '';
      return { provider: 'openai', reply: text, suggestedActions: [] };
    }

    if (env.aiProvider === 'gemini') {
      const model = env.aiModel || 'gemini-2.0-flash';
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          env.aiApiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPayload}` }] }],
          }),
        }
      );
      if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
      const json = await resp.json();
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return { provider: 'gemini', reply: text, suggestedActions: [] };
    }

    if (env.aiProvider === 'anthropic') {
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': env.aiApiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: env.aiModel || 'claude-3-5-sonnet-latest',
          max_tokens: 700,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPayload }],
        }),
      });
      if (!resp.ok) throw new Error(`Anthropic HTTP ${resp.status}`);
      const json = await resp.json();
      const text = json.content?.[0]?.text || '';
      return { provider: 'anthropic', reply: text, suggestedActions: [] };
    }
  } catch (err) {
    console.warn('[AI_FALLBACK]', err.message);
  }

  return runDeterministicMentor({ mode, prompt, context });
}
