import express from 'express';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { env } from '../../config/env.js';
import { query } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

const REQUEST_TIMEOUT_MS = 18000;
const RETRY_DELAY_MS = 400;

const noteSchema = z.object({
  kind: z.enum(['note', 'phrase']).default('note'),
  title: z.string().trim().min(1).max(160),
  body: z.string().max(12000).default(''),
  japaneseText: z.string().max(500).default(''),
  reading: z.string().max(500).default(''),
  romaji: z.string().max(500).default(''),
  meaning: z.string().max(2000).default(''),
});

const tutor = env.geminiApiKey
  ? { provider: 'gemini', apiKey: env.geminiApiKey, model: env.geminiModel }
  : env.nvidiaApiKey
    ? { provider: 'nvidia', apiKey: env.nvidiaApiKey, model: env.nvidiaModel }
    : null;

const geminiClient = env.geminiApiKey
  ? new GoogleGenAI({ apiKey: env.geminiApiKey })
  : null;

router.get('/status', (_req, res) => ok(res, {
  provider: tutor?.provider || 'offline',
  configured: Boolean(tutor),
  model: tutor?.model || null,
}));

router.get('/notes', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT id, kind, title, body, japanese_text, reading, romaji, meaning, created_at, updated_at
     FROM japanese_study_notes WHERE user_id = $1 ORDER BY updated_at DESC, created_at DESC`,
    [req.auth.userId]
  );
  return ok(res, rows);
}));

router.post('/notes', validateBody(noteSchema), asyncHandler(async (req, res) => {
  const note = req.body;
  const { rows } = await query(
    `INSERT INTO japanese_study_notes (user_id, kind, title, body, japanese_text, reading, romaji, meaning)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING id, kind, title, body, japanese_text, reading, romaji, meaning, created_at, updated_at`,
    [req.auth.userId, note.kind, note.title, note.body, note.japaneseText, note.reading, note.romaji, note.meaning]
  );
  return created(res, rows[0]);
}));

router.patch('/notes/:id', validateBody(noteSchema), asyncHandler(async (req, res) => {
  const note = req.body;
  const { rows } = await query(
    `UPDATE japanese_study_notes SET kind=$3, title=$4, body=$5, japanese_text=$6,
       reading=$7, romaji=$8, meaning=$9, updated_at=NOW()
     WHERE id=$1 AND user_id=$2
     RETURNING id, kind, title, body, japanese_text, reading, romaji, meaning, created_at, updated_at`,
    [req.params.id, req.auth.userId, note.kind, note.title, note.body, note.japaneseText, note.reading, note.romaji, note.meaning]
  );
  if (!rows[0]) throw new AppError(404, 'NOTE_NOT_FOUND', 'Study note not found.');
  return ok(res, rows[0]);
}));

router.delete('/notes/:id', asyncHandler(async (req, res) => {
  const { rowCount } = await query(
    'DELETE FROM japanese_study_notes WHERE id=$1 AND user_id=$2',
    [req.params.id, req.auth.userId]
  );
  if (!rowCount) throw new AppError(404, 'NOTE_NOT_FOUND', 'Study note not found.');
  return ok(res, { deleted: true });
}));

const lessonSchema = z.object({
  mode: z.enum(['lesson', 'phrase', 'quiz']).default('lesson'),
  level: z.enum(['beginner', 'n5', 'n4', 'n3', 'n2', 'n1']).default('beginner'),
  topic: z.string().trim().max(160).default('useful everyday Japanese'),
});

const lessonResponseSchema = z.object({
  title: z.string().min(1).max(200),
  japanese: z.string().min(1).max(600),
  reading: z.string().max(600),
  romaji: z.string().max(600),
  meaning: z.string().min(1).max(1200),
  explanation: z.string().min(1).max(3000),
  exampleJapanese: z.string().max(600),
  exampleReading: z.string().max(600),
  exampleRomaji: z.string().max(600),
  exampleMeaning: z.string().max(1200),
  vocabulary: z.array(z.object({
    word: z.string().min(1).max(120),
    reading: z.string().max(150),
    romaji: z.string().max(150),
    meaning: z.string().min(1).max(400),
  })).min(2).max(6),
  question: z.string().min(1).max(800),
  choices: z.array(z.string().min(1).max(350)).length(4),
  answerIndex: z.number().int().min(0).max(3),
  answerExplanation: z.string().min(1).max(1200),
  encouragement: z.string().min(1).max(300),
});

const lessonJsonSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    japanese: { type: 'string' },
    reading: { type: 'string' },
    romaji: { type: 'string' },
    meaning: { type: 'string' },
    explanation: { type: 'string' },
    exampleJapanese: { type: 'string' },
    exampleReading: { type: 'string' },
    exampleRomaji: { type: 'string' },
    exampleMeaning: { type: 'string' },
    vocabulary: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          word: { type: 'string' },
          reading: { type: 'string' },
          romaji: { type: 'string' },
          meaning: { type: 'string' },
        },
        required: ['word', 'reading', 'romaji', 'meaning'],
      },
    },
    question: { type: 'string' },
    choices: {
      type: 'array',
      items: { type: 'string' },
    },
    answerIndex: { type: 'integer' },
    answerExplanation: { type: 'string' },
    encouragement: { type: 'string' },
  },
  required: [
    'title',
    'japanese',
    'reading',
    'romaji',
    'meaning',
    'explanation',
    'exampleJapanese',
    'exampleReading',
    'exampleRomaji',
    'exampleMeaning',
    'vocabulary',
    'question',
    'choices',
    'answerIndex',
    'answerExplanation',
    'encouragement',
  ],
};

function parseLesson(content) {
  let parsed;
  try {
    parsed = JSON.parse(content.trim());
  } catch {
    const start = content.indexOf('{');
    const end = content.lastIndexOf('}');
    if (start < 0 || end <= start) {
      throw new Error('The language tutor returned an unreadable lesson. Please try again.');
    }
    try {
      parsed = JSON.parse(content.slice(start, end + 1));
    } catch {
      throw new Error('The language tutor returned malformed JSON. Please try again.');
    }
  }

  const validated = lessonResponseSchema.safeParse(parsed);
  if (!validated.success) {
    throw new Error('The language tutor returned an incomplete lesson. Please try again.');
  }
  return validated.data;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestGeminiLesson(model, system, user) {
  if (!geminiClient) {
    throw new Error('Gemini client is not configured.');
  }

  const interaction = await geminiClient.interactions.create({
    model,
    input: `${system}\n\n${user}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: lessonJsonSchema,
    },
  });

  const rawText = interaction?.output_text ?? interaction?.outputText;
  const text = typeof rawText === 'string' ? rawText.trim() : '';

  if (!text) {
    console.error('Gemini interaction returned empty output:', {
      model,
      id: interaction?.id,
      status: interaction?.status,
      keys: Object.keys(interaction || {}),
    });
    throw new AppError(502, 'TUTOR_EMPTY_RESPONSE', 'The Japanese tutor returned an empty lesson. Please try again.');
  }

  return text;
}

async function requestNvidiaLesson(model, apiKey, system, user) {
  const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      max_tokens: 1400,
      temperature: 0.4,
      reasoning_effort: 'low',
      stream: false,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    let detail = '';
    try {
      const errPayload = await response.clone().json();
      detail = errPayload.error?.message || errPayload.message || '';
    } catch {
      detail = '';
    }
    throw new AppError(
      502,
      'TUTOR_REQUEST_FAILED',
      `NVIDIA Japanese tutor returned HTTP ${response.status}.${detail ? ` ${String(detail).slice(0, 400)}` : ''}`
    );
  }

  const payload = await response.json();
  const message = payload?.choices?.[0]?.message;
  const text = typeof message?.content === 'string' ? message.content.trim() : '';

  if (!text) {
    console.error('NVIDIA returned empty message content:', {
      model,
      finishReason: payload?.choices?.[0]?.finish_reason,
      hasReasoningContent: Boolean(message?.reasoning_content),
    });
    throw new AppError(502, 'TUTOR_EMPTY_RESPONSE', 'The Japanese tutor returned an empty lesson. Please try again.');
  }

  return text;
}

function isTransientError(error) {
  if (error instanceof AppError) {
    return ['TUTOR_EMPTY_RESPONSE', 'TUTOR_REQUEST_FAILED'].includes(error.code);
  }
  return error?.name === 'TimeoutError' || error?.name === 'AbortError' || Boolean(error);
}

router.post('/lesson', validateBody(lessonSchema), asyncHandler(async (req, res) => {
  if (!tutor) {
    throw new AppError(
      503,
      'TUTOR_NOT_CONFIGURED',
      'Add GEMINI_API_KEY to the server environment and restart the API to use the Japanese tutor.'
    );
  }

  const { mode, level, topic } = req.body;
  const system = [
    'You are a concise, accurate Japanese language teacher for an English speaker.',
    'Distinguish kanji, kana reading, and romaji accurately without inventing kanji readings.',
    'Keep explanation under 120 words and answerExplanation under 60 words.',
    'Provide 3 concise vocabulary items and 4 short quiz choices.',
  ].join(' ');
  const user = `Create a concise ${mode} for level ${level} on: ${topic || 'useful everyday Japanese'}.`;

  let activeTutor = tutor;
  let content = '';

  if (tutor.provider === 'gemini') {
    try {
      content = await requestGeminiLesson(tutor.model, system, user);
    } catch (firstError) {
      if (isTransientError(firstError)) {
        await wait(RETRY_DELAY_MS);
        try {
          content = await requestGeminiLesson(tutor.model, system, user);
        } catch (secondError) {
          if (env.nvidiaApiKey) {
            activeTutor = { provider: 'nvidia', apiKey: env.nvidiaApiKey, model: env.nvidiaModel };
            content = await requestNvidiaLesson(activeTutor.model, activeTutor.apiKey, system, user);
          } else {
            throw secondError;
          }
        }
      } else {
        throw firstError;
      }
    }
  } else {
    content = await requestNvidiaLesson(activeTutor.model, activeTutor.apiKey, system, user);
  }

  try {
    return ok(res, {
      ...parseLesson(content),
      level,
      mode,
      provider: activeTutor.provider,
      model: activeTutor.model,
    });
  } catch (error) {
    throw new AppError(
      502,
      'TUTOR_INVALID_LESSON',
      error.message || 'The Japanese tutor returned an invalid lesson.'
    );
  }
}));

export default router;