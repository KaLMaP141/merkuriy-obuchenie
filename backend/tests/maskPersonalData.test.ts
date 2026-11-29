import { describe, expect, it } from 'vitest';
import { EMAIL_MASK, PHONE_MASK, maskPersonalData, redactSecret } from '../src/services/maskPersonalData';

describe('maskPersonalData — защита персональных данных (NFR-02)', () => {
  it('маскирует адрес электронной почты', () => {
    expect(maskPersonalData('Пишите на ivanov.p@mail.ru')).toBe(`Пишите на ${EMAIL_MASK}`);
  });

  it('маскирует телефон в разных форматах', () => {
    for (const phone of ['+7 (912) 345-67-89', '89123456789', '+79123456789', '8 912 345 67 89']) {
      expect(maskPersonalData(`Мой номер ${phone}.`)).toBe(`Мой номер ${PHONE_MASK}.`);
    }
  });

  it('не изменяет номер договора и обычный текст', () => {
    const text = 'Здравствуйте, договор № 4512, компания «Меркурий»';
    expect(maskPersonalData(text)).toBe(text);
  });

  it('удаляет секретный ключ из сообщения', () => {
    expect(redactSecret('ключ sk-test-123 отклонен', 'sk-test-123')).toBe('ключ *** отклонен');
  });
});
