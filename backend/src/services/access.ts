/** Проверка доступа к курсу: оператор видит только назначенные курсы. */
import type pg from 'pg';
import type { SessionPayload } from '../auth/token';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function ensureCourseAccess(
  db: pg.Pool | pg.PoolClient,
  session: SessionPayload,
  courseId: number,
): Promise<void> {
  if (session.role !== 'operator') return; // наставник и администратор
  const { rowCount } = await db.query(
    'SELECT 1 FROM enrollments WHERE user_id = $1 AND course_id = $2',
    [session.userId, courseId],
  );
  if (!rowCount) {
    throw new HttpError(403, 'FORBIDDEN', 'Курс не назначен пользователю');
  }
}

export function parseId(value: unknown): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'BAD_REQUEST', 'Некорректный идентификатор');
  }
  return id;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
