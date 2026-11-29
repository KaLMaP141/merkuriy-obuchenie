/**
 * Расчет игровых баллов за учебную попытку (требование FR-08).
 *
 * Правила:
 *  - правильный ответ на задание дает 10 баллов, но только один раз;
 *  - завершение обязательного модуля (урока) дает бонус 50 баллов, тоже один раз;
 *  - повторная отправка уже засчитанного ответа новых баллов не дает.
 *
 * Функция чистая: не обращается к базе данных, поэтому покрывается
 * модульными тестами (tests/calculateReward.test.ts).
 */

export const QUESTION_POINTS = 10;
export const MODULE_BONUS_POINTS = 50;

export interface RewardInput {
  /** Ответ на задание правильный */
  isCorrect: boolean;
  /** За это задание пользователь уже получал баллы */
  alreadyRewarded: boolean;
  /** После этой попытки все обязательные задания модуля выполнены правильно */
  moduleCompleted: boolean;
  /** Бонус за этот модуль уже начислялся */
  moduleBonusAwarded: boolean;
}

export interface RewardResult {
  questionPoints: number;
  modulePoints: number;
  totalPoints: number;
}

export function calculateReward(input: RewardInput): RewardResult {
  const questionPoints =
    input.isCorrect && !input.alreadyRewarded ? QUESTION_POINTS : 0;

  const modulePoints =
    input.moduleCompleted && !input.moduleBonusAwarded ? MODULE_BONUS_POINTS : 0;

  return {
    questionPoints,
    modulePoints,
    totalPoints: questionPoints + modulePoints,
  };
}
