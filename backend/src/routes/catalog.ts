/**
 * Учебные материалы:
 *   GET  /api/projects     — доступные проекты и курсы
 *   POST /api/projects     — создание проекта (наставник, администратор; FR-03)
 *   GET  /api/courses/:id  — структура курса
 *   GET  /api/lessons/:id  — содержание урока и задания без правильных ответов
 */
import { Router } from 'express';
import { pool } from '../db';
import { requireRole } from '../middleware/auth';
import { ensureCourseAccess, HttpError, parseId } from '../services/access';

export const catalogRouter = Router();

catalogRouter.get('/projects', async (req, res) => {
  const session = req.session!;
  const { rows } = await pool.query(
    `SELECT p.id AS project_id, p.title AS project_title, p.description,
            c.id AS course_id, c.title AS course_title, c.summary,
            COALESCE(pr.percent, 0) AS percent
       FROM projects p
       JOIN courses c ON c.project_id = p.id
       LEFT JOIN progress pr ON pr.course_id = c.id AND pr.user_id = $1
      WHERE p.status = 'active'
        AND ($2 <> 'operator' OR EXISTS (
              SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.user_id = $1))
      ORDER BY p.id, c.id`,
    [session.userId, session.role],
  );

  const projects = new Map<number, any>();
  for (const r of rows) {
    if (!projects.has(r.project_id)) {
      projects.set(r.project_id, {
        id: r.project_id, title: r.project_title, description: r.description, courses: [],
      });
    }
    projects.get(r.project_id).courses.push({
      id: r.course_id, title: r.course_title, summary: r.summary, percent: r.percent,
    });
  }
  res.json([...projects.values()]);
});

catalogRouter.post('/projects', requireRole('mentor', 'admin'), async (req, res) => {
  const { title, description = '' } = req.body ?? {};
  if (typeof title !== 'string' || title.trim() === '') {
    throw new HttpError(400, 'BAD_REQUEST', 'Укажите название проекта');
  }
  const { rows } = await pool.query(
    'INSERT INTO projects (title, description) VALUES ($1, $2) RETURNING id, title, description, status',
    [title.trim(), String(description)],
  );
  res.status(201).json(rows[0]);
});

catalogRouter.get('/courses/:id', async (req, res) => {
  const courseId = parseId(req.params.id);
  const course = (await pool.query('SELECT id, title, summary FROM courses WHERE id = $1', [courseId])).rows[0];
  if (!course) throw new HttpError(404, 'NOT_FOUND', 'Курс не найден');
  await ensureCourseAccess(pool, req.session!, courseId);

  const lessons = await pool.query(
    'SELECT id, position, title FROM lessons WHERE course_id = $1 ORDER BY position',
    [courseId],
  );
  res.json({ ...course, lessons: lessons.rows });
});

catalogRouter.get('/lessons/:id', async (req, res) => {
  const lessonId = parseId(req.params.id);
  const lesson = (
    await pool.query(
      'SELECT id, course_id, title, content, ai_scenario FROM lessons WHERE id = $1',
      [lessonId],
    )
  ).rows[0];
  if (!lesson) throw new HttpError(404, 'NOT_FOUND', 'Урок не найден');
  await ensureCourseAccess(pool, req.session!, lesson.course_id);

  const questions = await pool.query(
    `SELECT q.id, q.prompt, q.options,
            EXISTS (SELECT 1 FROM attempts a
                     WHERE a.question_id = q.id AND a.user_id = $2 AND a.is_correct) AS solved
       FROM questions q WHERE q.lesson_id = $1 ORDER BY q.id`,
    [lessonId, req.session!.userId],
  );
  res.json({
    id: lesson.id,
    courseId: lesson.course_id,
    title: lesson.title,
    content: lesson.content,
    aiScenario: lesson.ai_scenario,
    questions: questions.rows,
  });
});
