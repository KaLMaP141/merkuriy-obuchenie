/**
 * ИИ-тренажер (FR-07):
 *   POST /api/ai/sessions               — новая тренировочная сессия по уроку
 *   POST /api/ai/sessions/:id/messages  — реплика оператора и разбор ИИ
 *
 * Реплика сохраняется до обращения к модели, поэтому при сбое внешнего
 * сервиса текст не теряется, а учебные задания и баллы не затрагиваются
 * (NFR-06, TC-07.8). Сообщение с тем же clientMessageId повторно не
 * обрабатывается (TC-07.7): строка сессии блокируется SELECT ... FOR UPDATE.
 */
import { Router } from 'express';
import { pool, withTransaction } from '../db';
import { config } from '../config';
import {
  AI_USER_MESSAGES,
  AiServiceError,
  createHttpAiClient,
  createMockAiClient,
  type AiClient,
} from '../services/aiAdapter';
import { maskPersonalData } from '../services/maskPersonalData';
import { ensureCourseAccess, HttpError, parseId, UUID_RE } from '../services/access';
import { logger } from '../services/logger';

export const aiRouter = Router();

const aiClient: AiClient =
  config.ai.mode === 'http'
    ? createHttpAiClient({ apiUrl: config.ai.apiUrl, apiKey: config.ai.apiKey, model: config.ai.model })
    : createMockAiClient();

interface StoredMessage {
  clientMessageId: string;
  text: string;
  status: 'answered' | 'failed';
  feedback?: { feedback: string; errors: string[]; recommendations: string[] };
  errorCode?: string;
  createdAt: string;
}

aiRouter.post('/sessions', async (req, res) => {
  const lessonId = parseId(req.body?.lessonId);
  const lesson = (
    await pool.query('SELECT id, course_id, ai_scenario FROM lessons WHERE id = $1', [lessonId])
  ).rows[0];
  if (!lesson || !lesson.ai_scenario) {
    throw new HttpError(404, 'NOT_FOUND', 'Для урока нет учебной ситуации');
  }
  await ensureCourseAccess(pool, req.session!, lesson.course_id);

  const { rows } = await pool.query(
    'INSERT INTO ai_sessions (user_id, lesson_id) VALUES ($1, $2) RETURNING id, status, created_at',
    [req.session!.userId, lessonId],
  );
  res.status(201).json({ ...rows[0], scenario: lesson.ai_scenario, messages: [] });
});

aiRouter.post('/sessions/:id/messages', async (req, res) => {
  const sessionId = parseId(req.params.id);
  const { clientMessageId, text } = req.body ?? {};
  if (typeof clientMessageId !== 'string' || !UUID_RE.test(clientMessageId)) {
    throw new HttpError(400, 'BAD_REQUEST', 'Некорректный идентификатор сообщения');
  }
  if (typeof text !== 'string' || text.trim() === '' || text.length > 2000) {
    throw new HttpError(400, 'BAD_REQUEST', 'Введите реплику длиной до 2000 символов');
  }

  const outcome = await withTransaction(async (db) => {
    const session = (
      await db.query(
        `SELECT s.id, s.messages, l.content, l.ai_scenario
           FROM ai_sessions s JOIN lessons l ON l.id = s.lesson_id
          WHERE s.id = $1 AND s.user_id = $2
          FOR UPDATE OF s`,
        [sessionId, req.session!.userId],
      )
    ).rows[0];
    if (!session) throw new HttpError(404, 'NOT_FOUND', 'Сессия не найдена');

    const messages: StoredMessage[] = session.messages;
    const previous = messages.find((m) => m.clientMessageId === clientMessageId);
    if (previous?.status === 'answered') {
      return { message: previous, duplicate: true };
    }

    const message: StoredMessage = previous ?? {
      clientMessageId,
      text: maskPersonalData(text.trim()),
      status: 'failed',
      createdAt: new Date().toISOString(),
    };

    try {
      message.feedback = await aiClient.requestFeedback({
        scenario: session.ai_scenario,
        instruction: session.content,
        operatorReply: message.text,
      });
      message.status = 'answered';
      delete message.errorCode;
    } catch (error) {
      const code = error instanceof AiServiceError ? error.code : 'AI_UNAVAILABLE';
      logger.error(code, `ai_session=${sessionId}: ${(error as Error).message}`);
      message.status = 'failed';
      message.errorCode = code;
    }

    const updated = previous ? messages : [...messages, message];
    await db.query('UPDATE ai_sessions SET messages = $1 WHERE id = $2', [
      JSON.stringify(updated),
      sessionId,
    ]);
    return { message, duplicate: false };
  });

  const { message, duplicate } = outcome;
  if (message.status === 'answered') {
    res.json({ ...message, duplicate });
    return;
  }
  const code = message.errorCode as keyof typeof AI_USER_MESSAGES;
  res.status(503).json({
    error: code,
    message: AI_USER_MESSAGES[code],
    saved: true,
    clientMessageId: message.clientMessageId,
  });
});
