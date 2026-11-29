import { describe, expect, it } from 'vitest';
import { calculateProgress, isLessonCompleted } from '../src/services/progress';

describe('calculateProgress — учебный прогресс (FR-09)', () => {
  const lessons = [
    { lessonId: 1, requiredQuestionIds: [1, 2] },
    { lessonId: 2, requiredQuestionIds: [3] },
  ];

  it('урок не завершен, пока не решены все обязательные задания', () => {
    expect(isLessonCompleted(lessons[0], new Set([1]))).toBe(false);
    expect(isLessonCompleted(lessons[0], new Set([1, 2]))).toBe(true);
  });

  it('процент завершения считается по урокам', () => {
    expect(calculateProgress(lessons, new Set())).toEqual({ completedLessons: 0, totalLessons: 2, percent: 0 });
    expect(calculateProgress(lessons, new Set([1, 2]))).toEqual({ completedLessons: 1, totalLessons: 2, percent: 50 });
    expect(calculateProgress(lessons, new Set([1, 2, 3])).percent).toBe(100);
  });

  it('курс без уроков — 0%', () => {
    expect(calculateProgress([], new Set()).percent).toBe(0);
  });
});
