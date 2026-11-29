import { describe, expect, it } from 'vitest';
import { calculateReward } from '../src/services/calculateReward';

describe('calculateReward — расчет игровых баллов (FR-08, TC-04, TC-05)', () => {
  const base = { isCorrect: false, alreadyRewarded: false, moduleCompleted: false, moduleBonusAwarded: false };

  it('ошибочный ответ — 0 баллов', () => {
    expect(calculateReward(base).totalPoints).toBe(0);
  });

  it('правильный ответ — 10 баллов', () => {
    expect(calculateReward({ ...base, isCorrect: true })).toEqual({
      questionPoints: 10, modulePoints: 0, totalPoints: 10,
    });
  });

  it('повтор засчитанного ответа — 0 новых баллов', () => {
    expect(calculateReward({ ...base, isCorrect: true, alreadyRewarded: true }).totalPoints).toBe(0);
  });

  it('правильный ответ, завершающий модуль, — 10 + 50 баллов', () => {
    expect(calculateReward({ ...base, isCorrect: true, moduleCompleted: true })).toEqual({
      questionPoints: 10, modulePoints: 50, totalPoints: 60,
    });
  });

  it('повторное завершение модуля — бонус не начисляется', () => {
    const r = calculateReward({ ...base, isCorrect: true, alreadyRewarded: true, moduleCompleted: true, moduleBonusAwarded: true });
    expect(r.totalPoints).toBe(0);
  });

  it('сценарий вертикального среза: два правильных ответа и бонус — 70 баллов', () => {
    const first = calculateReward({ ...base, isCorrect: true });
    const second = calculateReward({ ...base, isCorrect: true, moduleCompleted: true });
    const repeat = calculateReward({ ...base, isCorrect: true, alreadyRewarded: true, moduleCompleted: true, moduleBonusAwarded: true });
    expect(first.totalPoints + second.totalPoints + repeat.totalPoints).toBe(70);
  });
});
