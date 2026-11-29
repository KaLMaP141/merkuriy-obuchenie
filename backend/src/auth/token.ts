/**
 * Пользовательская сессия в виде подписанного токена (HMAC-SHA256).
 * Токен содержит идентификатор пользователя, роль и срок действия.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export type Role = 'operator' | 'mentor' | 'admin';

export interface SessionPayload {
  userId: number;
  role: Role;
  exp: number; // время окончания, мс
}

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // рабочая смена

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

export function issueToken(
  userId: number,
  role: Role,
  secret: string,
  now: number = Date.now(),
): string {
  const payload: SessionPayload = { userId, role, exp: now + SESSION_TTL_MS };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${data}.${sign(data, secret)}`;
}

export function verifyToken(
  token: string,
  secret: string,
  now: number = Date.now(),
): SessionPayload | null {
  const [data, signature] = token.split('.');
  if (!data || !signature) return null;
  const expected = Buffer.from(sign(data, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString()) as SessionPayload;
    return payload.exp > now ? payload : null;
  } catch {
    return null;
  }
}
