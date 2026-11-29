/** GET /api/progress/me — баллы, достижения и прогресс текущего пользователя. */
import { Router } from 'express';
import { pool } from '../db';

export const progressRouter = Router();

progressRouter.get('/me', async (req, res) => {
  const userId = req.session!.userId;
  const [balance, achievements, courses] = await Promise.all([
    pool.query(
      'SELECT COALESCE(SUM(points), 0)::int AS points FROM point_transactions WHERE user_id = $1',
      [userId],
    ),
    pool.query(
      'SELECT code, title, awarded_at FROM achievements WHERE user_id = $1 ORDER BY awarded_at',
      [userId],
    ),
    pool.query(
      `SELECT c.id AS course_id, c.title, p.completed_lessons, p.total_lessons, p.percent, p.updated_at
         FROM progress p JOIN courses c ON c.id = p.course_id
        WHERE p.user_id = $1 ORDER BY c.id`,
      [userId],
    ),
  ]);

  const points = balance.rows[0].points;
  res.json({
    points,
    level: Math.floor(points / 100) + 1,
    achievements: achievements.rows,
    courses: courses.rows,
  });
});
