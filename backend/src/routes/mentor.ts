/**
 * Кабинет наставника (FR-10):
 *   GET /api/mentor/results          — результаты закрепленных операторов
 *   GET /api/mentor/results/:userId  — результаты одного оператора
 * Наставник видит только своих операторов, администратор — всех.
 * Оператору маршрут недоступен (HTTP 403).
 */
import { Router } from 'express';
import { pool } from '../db';
import { requireRole } from '../middleware/auth';
import { HttpError, parseId } from '../services/access';

export const mentorRouter = Router();
mentorRouter.use(requireRole('mentor', 'admin'));

const RESULTS_SQL = `
  SELECT u.id AS user_id, u.display_name, c.title AS course_title,
         COALESCE(p.percent, 0) AS percent,
         (SELECT COALESCE(SUM(points), 0)::int FROM point_transactions t WHERE t.user_id = u.id) AS points,
         (SELECT COUNT(*)::int FROM attempts a WHERE a.user_id = u.id) AS attempts,
         (SELECT MAX(created_at) FROM attempts a WHERE a.user_id = u.id) AS last_activity
    FROM users u
    JOIN enrollments e ON e.user_id = u.id
    JOIN courses c ON c.id = e.course_id
    LEFT JOIN progress p ON p.user_id = u.id AND p.course_id = c.id
   WHERE u.role = 'operator'
     AND ($1 = 'admin' OR u.mentor_id = $2)`;

mentorRouter.get('/results', async (req, res) => {
  const { role, userId } = req.session!;
  const { rows } = await pool.query(`${RESULTS_SQL} ORDER BY u.display_name, c.id`, [role, userId]);
  res.json(rows);
});

mentorRouter.get('/results/:userId', async (req, res) => {
  const { role, userId } = req.session!;
  const operatorId = parseId(req.params.userId);
  const { rows } = await pool.query(`${RESULTS_SQL} AND u.id = $3 ORDER BY c.id`, [role, userId, operatorId]);
  if (rows.length === 0) {
    throw new HttpError(403, 'FORBIDDEN', 'Оператор не закреплен за наставником');
  }
  res.json(rows);
});
