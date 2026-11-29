/** Учебный материал и тестирование: ответ проверяется на сервере. */
import { useEffect, useState } from 'react';
import { api, ApiError, newOperationId } from '../api';
import type { AttemptResult, Lesson, Question } from '../types';
import type { Route } from '../App';

function QuestionCard({ question }: { question: Question }) {
  const [answer, setAnswer] = useState<number | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (answer === null) return;
    setBusy(true);
    setError('');
    try {
      const r = await api<AttemptResult>('/attempts', {
        method: 'POST',
        body: { attemptKey: newOperationId(), questionId: question.id, answer },
      });
      setResult(r);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Сервер недоступен');
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="card question">
      <legend>{question.prompt}</legend>
      {question.solved && !result && <p className="muted">Задание уже выполнено.</p>}
      {question.options.map((option, index) => (
        <label key={index} className="option">
          <input
            type="radio"
            name={`q${question.id}`}
            checked={answer === index}
            onChange={() => setAnswer(index)}
          />
          {option}
        </label>
      ))}
      <button className="primary" disabled={answer === null || busy} onClick={submit}>
        Проверить
      </button>
      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <div className={result.isCorrect ? 'ok' : 'error'} role="status">
          <p>{result.isCorrect ? 'Верно!' : 'Неверно.'} {result.explanation}</p>
          <p>
            Начислено: {result.reward.totalPoints} балл(ов)
            {result.reward.modulePoints > 0 && ` (в том числе бонус за модуль ${result.reward.modulePoints})`}.
            Баланс: {result.balance}
          </p>
        </div>
      )}
    </fieldset>
  );
}

export function LessonPage({ id, navigate }: { id: number; navigate: (r: Route) => void }) {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Lesson>(`/lessons/${id}`)
      .then(setLesson)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Ошибка загрузки'));
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!lesson) return <p className="muted">Загрузка…</p>;

  return (
    <>
      <h2>{lesson.title}</h2>
      <article className="card">{lesson.content}</article>
      <h2>Проверка знаний</h2>
      {lesson.questions.map((q) => <QuestionCard key={q.id} question={q} />)}
      {lesson.aiScenario && (
        <button className="secondary" onClick={() => navigate({ page: 'trainer', lessonId: lesson.id })}>
          Перейти к ИИ-тренажеру
        </button>
      )}
    </>
  );
}
