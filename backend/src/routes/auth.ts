/** POST /api/auth/login — вход и создание пользовательской сессии (FR-01). */
import { Router } from 'express';
import { pool } from '../db';
import { config } from '../config';
import { verifyPassword } from '../auth/password';
import { issueToken } from '../auth/token';

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'BAD_REQUEST', message: 'Укажите электронную почту и пароль' });
    return;
  }

  const { rows } = await pool.query(
    'SELECT id, display_name, email, role, password_hash FROM users WHERE email = $1',
    [email.trim().toLowerCase()],
  );
  const user = rows[0];
  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Неверная почта или пароль' });
    return;
  }

  res.json({
    token: issueToken(user.id, user.role, config.sessionSecret),
    user: { id: user.id, displayName: user.display_name, email: user.email, role: user.role },
  });
});
