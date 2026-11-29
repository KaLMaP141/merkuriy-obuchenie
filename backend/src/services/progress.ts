/**
 * Расчет учебного прогресса по курсу (требование FR-09).
 * Урок считается завершенным, когда все его обязательные задания
 * выполнены правильно хотя бы один раз.
 */

export interface LessonState {
  lessonId: number;
  requiredQuestionIds: number[];
}

export interface ProgressResult {
  completedLessons: number;
  totalLessons: number;
  percent: number;
}

export function isLessonCompleted(
  lesson: LessonState,
  correctlyAnswered: ReadonlySet<number>,
): boolean {
  if (lesson.requiredQuestionIds.length === 0) return false;
  return lesson.requiredQuestionIds.every((id) => correctlyAnswered.has(id));
}

export function calculateProgress(
  lessons: LessonState[],
  correctlyAnswered: ReadonlySet<number>,
): ProgressResult {
  const totalLessons = lessons.length;
  const completedLessons = lessons.filter((l) =>
    isLessonCompleted(l, correctlyAnswered),
  ).length;
  const percent =
    totalLessons === 0 ? 0 : Math.round((completedLessons / totalLessons) * 100);
  return { completedLessons, totalLessons, percent };
}
