/**
 * POST /api/attempts — проверка ответа, начисление баллов, обновление прогресса
 * (FR-06, FR-08, FR-09). Все изменения выполняются в одной транзакции.
 *
 * Тело запроса: { attemptKey: UUID, questionId: number, answer: number }
 * attemptKey формирует клиент; повторный запрос с тем же ключом возвращает
 * сохраненный результат без нового начисления (TC-05).
 */
import { Router } from 'express';
import type pg from 'pg';
import { withTransaction } from '../db';
import { calculateReward } from '../services/calculateReward';
import { calculateProgress, isLessonCompleted, type LessonState } from '../services/progress';
import { ensureCourseAccess, HttpError, parseId, UUID_RE } from '../services/access';

export const attemptsRouter = Router();

async function pointsBalance(db: pg.PoolClient, userId: number): Promise<number> {
  const { rows } = await db.query(
    'SELECT COALESCE(SUM(points), 0)::int AS balance FROM point_transactions WHERE user_id = $1',
    [userId],
  );
  return rows[0].balance;
}

async function correctlyAnswered(db: pg.PoolClient, userId: number, courseId: number) {
  const { rows } = await db.query(
    `SELECT DISTINCT a.question_id
       FROM attempts a
       JOIN questions q ON q.id = a.question_id
       JOIN lessons l ON l.id = q.lesson_id
      WHERE a.user_id = $1 AND l.course_id = $2 AND a.is_correct`,
    [userId, courseId],
  );
  return new Set<number>(rows.map((r) => r.question_id));
}

async function courseLessons(db: pg.PoolClient, courseId: number): Promise<LessonState[]> {
  const { rows } = await db.query(
    `SELECT l.id AS lesson_id,
            COALESCE(array_agg(q.id) FILTER (WHERE q.is_required), '{}') AS required
       FROM lessons l
       LEFT JOIN questions q ON q.lesson_id = l.id
      WHERE l.course_id = $1
      GROUP BY l.id ORDER BY l.id`,
    [courseId],
  );
  return rows.map((r) => ({ lessonId: r.lesson_id, requiredQuestionIds: r.required }));
}

attemptsRouter.post('/', async (req, res) => {
  const session = req.session!;
  const { attemptKey, answer } = req.body ?? {};
  const questionId = parseId(req.body?.questionId);
  if (typeof attemptKey !== 'string' || !UUID_RE.test(attemptKey)) {
    throw new HttpError(400, 'BAD_REQUEST', 'Некорректный идентификатор попытки');
  }

  const result = await withTransaction(async (db) => {
    // Попытки одного пользователя обрабатываются последовательно.
    await db.query('SELECT pg_advisory_xact_lock($1)', [session.userId]);

    // Повтор того же запроса: возвращаем сохраненный результат.
    const existing = (
      await db.query(
        'SELECT id, user_id, question_id, is_correct FROM attempts WHERE attempt_key = $1',
        [attemptKey],
      )
    ).rows[0];
    if (existing) {
      if (existing.user_id !== session.userId) {
        throw new HttpError(409, 'CONFLICT', 'Идентификатор попытки уже использован');
      }
      return {
        attemptId: existing.id,
        isCorrect: existing.is_correct,
        duplicate: true,
        reward: { questionPoints: 0, modulePoints: 0, totalPoints: 0 },
        balance: await pointsBalance(db, session.userId),
      };
    }

    const question = (
      await db.query(
        `SELECT q.id, q.lesson_id, q.options, q.correct_option, q.explanation, l.course_id
           FROM questions q JOIN lessons l ON l.id = q.lesson_id WHERE q.id = $1`,
        [questionId],
      )
    ).rows[0];
    if (!question) throw new HttpError(404, 'NOT_FOUND', 'Задание не найдено');
    await ensureCourseAccess(db, session, question.course_id);

    if (!Number.isInteger(answer) || answer < 0 || answer >= question.options.length) {
      throw new HttpError(400, 'BAD_REQUEST', 'Выберите один из вариантов ответа');
    }
    const isCorrect = answer === question.correct_option;

    // 1. Сохранение попытки.
    const attemptId = (
      await db.query(
        `INSERT INTO attempts (attempt_key, user_id, question_id, answer, is_correct)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [attemptKey, session.userId, questionId, answer, isCorrect],
      )
    ).rows[0].id;

    // 2. Признаки для расчета награды.
    const alreadyRewarded = (
      await db.query(
        `SELECT 1 FROM point_transactions
          WHERE user_id = $1 AND reason = 'question' AND source_id = $2`,
        [session.userId, questionId],
      )
    ).rowCount! > 0;
    const moduleBonusAwarded = (
      await db.query(
        `SELECT 1 FROM point_transactions
          WHERE user_id = $1 AND reason = 'module' AND source_id = $2`,
        [session.userId, question.lesson_id],
      )
    ).rowCount! > 0;

    const lessons = await courseLessons(db, question.course_id);
    const solved = await correctlyAnswered(db, session.userId, question.course_id);
    const lesson = lessons.find((l) => l.lessonId === question.lesson_id)!;
    const moduleCompleted = isLessonCompleted(lesson, solved);

    // 3. Расчет и запись награды.
    const reward = calculateReward({ isCorrect, alreadyRewarded, moduleCompleted, moduleBonusAwarded });
    if (reward.questionPoints > 0) {
      await db.query(
        `INSERT INTO point_transactions (user_id, attempt_id, reason, source_id, points)
         VALUES ($1, $2, 'question', $3, $4)`,
        [session.userId, attemptId, questionId, reward.questionPoints],
      );
    }
    if (reward.modulePoints > 0) {
      await db.query(
        `INSERT INTO point_transactions (user_id, attempt_id, reason, source_id, points)
         VALUES ($1, $2, 'module', $3, $4)`,
        [session.userId, attemptId, question.lesson_id, reward.modulePoints],
      );
      await db.query(
        `INSERT INTO achievements (user_id, code, title)
         VALUES ($1, 'first_module', 'Первый модуль пройден') ON CONFLICT DO NOTHING`,
        [session.userId],
      );
    }

    // 4. Обновление учебного прогресса.
    const progress = calculateProgress(lessons, solved);
    await db.query(
      `INSERT INTO progress (user_id, course_id, completed_lessons, total_lessons, percent, updated_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (user_id, course_id) DO UPDATE
         SET completed_lessons = EXCLUDED.completed_lessons,
             total_lessons = EXCLUDED.total_lessons,
             percent = EXCLUDED.percent,
             updated_at = now()`,
      [session.userId, question.course_id, progress.completedLessons, progress.totalLessons, progress.percent],
    );

    return {
      attemptId,
      isCorrect,
      explanation: question.explanation,
      duplicate: false,
      reward,
      balance: await pointsBalance(db, session.userId),
      progress,
    };
  });

  res.status(result.duplicate ? 200 : 201).json(result);
});
