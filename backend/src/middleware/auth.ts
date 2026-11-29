/** Проверка сессии и разграничение полномочий (FR-01, FR-02). */
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config';
import { verifyToken, type Role, type SessionPayload } from '../auth/token';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      session?: SessionPayload;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const session = token ? verifyToken(token, config.sessionSecret) : null;
  if (!session) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Требуется вход в систему' });
    return;
  }
  req.session = session;
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.session || !roles.includes(req.session.role)) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Недостаточно прав для операции' });
      return;
    }
    next();
  };
}
