/**
 * Маскирование персональных данных перед передачей текста во внешний
 * ИИ-сервис и в технический журнал (152-ФЗ, требование NFR-02).
 *
 * Заменяются адреса электронной почты и российские телефонные номера
 * в форматах +7 / 8 с пробелами, скобками и дефисами.
 */

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /(?:\+7|(?<!\d)8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}(?!\d)/g;

export const EMAIL_MASK = '[email скрыт]';
export const PHONE_MASK = '[телефон скрыт]';

export function maskPersonalData(text: string): string {
  return text.replace(EMAIL_RE, EMAIL_MASK).replace(PHONE_RE, PHONE_MASK);
}

/** Удаляет секретный ключ из строки (сообщения об ошибке, журнал). */
export function redactSecret(text: string, secret: string | undefined): string {
  if (!secret) return text;
  return text.split(secret).join('***');
}
