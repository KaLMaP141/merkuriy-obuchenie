import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../src/auth/password';
import { issueToken, verifyToken } from '../src/auth/token';

describe('авторизация (FR-01, NFR-02)', () => {
  it('пароль хранится в виде хеша и проверяется', () => {
    const hash = hashPassword('Merkuriy2026!');
    expect(hash).not.toContain('Merkuriy2026!');
    expect(verifyPassword('Merkuriy2026!', hash)).toBe(true);
    expect(verifyPassword('wrong', hash)).toBe(false);
  });

  it('токен сессии содержит роль и проверяет подпись', () => {
    const token = issueToken(3, 'operator', 'secret', 1000);
    expect(verifyToken(token, 'secret', 2000)).toMatchObject({ userId: 3, role: 'operator' });
    expect(verifyToken(token, 'other-secret', 2000)).toBeNull();
  });

  it('подмена роли в токене обнаруживается', () => {
    const [, signature] = issueToken(3, 'operator', 'secret').split('.');
    const forged = Buffer.from(JSON.stringify({ userId: 3, role: 'admin', exp: Date.now() + 1e6 })).toString('base64url');
    expect(verifyToken(`${forged}.${signature}`, 'secret')).toBeNull();
  });

  it('просроченная сессия отклоняется', () => {
    const token = issueToken(3, 'operator', 'secret', 0);
    expect(verifyToken(token, 'secret', 9 * 60 * 60 * 1000)).toBeNull();
  });
});
