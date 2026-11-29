/**
 * ИИ-тренажер: условия ситуации, история диалога, поле ответа.
 * При сбое ИИ текст реплики сохраняется, оператор повторяет отправку кнопкой.
 */
import { useEffect, useState } from 'react';
import { api, ApiError, newOperationId } from '../api';
import type { AiFeedback } from '../types';
import type { Route } from '../App';

interface Entry {
  id: string;
  text: string;
  feedback?: AiFeedback;
  error?: string;
}

export function TrainerPage({ lessonId, navigate }: { lessonId: number; navigate: (r: Route) => void }) {
  const [session, setSession] = useState<{ id: number; scenario: string } | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ id: number; scenario: string }>('/ai/sessions', { method: 'POST', body: { lessonId } }).then(setSession);
  }, [lessonId]);

  async function send(entry: Entry) {
    if (!session) return;
    setBusy(true);
    try {
      const r = await api<{ feedback: AiFeedback }>(`/ai/sessions/${session.id}/messages`, {
        method: 'POST',
        body: { clientMessageId: entry.id, text: entry.text },
      });
      entry = { ...entry, feedback: r.feedback, error: undefined };
    } catch (e) {
      entry = { ...entry, error: e instanceof ApiError ? e.message : 'Нет связи с сервером' };
    } finally {
      setBusy(false);
    }
    setEntries((list) => [...list.filter((x) => x.id !== entry.id), entry]);
  }

  function submitNew() {
    const entry = { id: newOperationId(), text: text.trim() };
    if (!entry.text) return;
    setText('');
    setEntries((list) => [...list, entry]);
    void send(entry);
  }

  if (!session) return <p className="muted">Подготовка тренировки…</p>;

  return (
    <>
      <section className="card scenario">
        <strong>Учебная ситуация:</strong> {session.scenario}
      </section>

      <section className="dialog" aria-live="polite">
        {entries.map((entry) => (
          <div key={entry.id} className="card">
            <p><strong>Вы:</strong> {entry.text}</p>
            {entry.feedback && (
              <div className="ok">
                <p>{entry.feedback.feedback}</p>
                {entry.feedback.errors.length > 0 && (
                  <ul>{entry.feedback.errors.map((e) => <li key={e}>Ошибка: {e}</li>)}</ul>
                )}
                {entry.feedback.recommendations.length > 0 && (
                  <ul>{entry.feedback.recommendations.map((r) => <li key={r}>Совет: {r}</li>)}</ul>
                )}
              </div>
            )}
            {entry.error && (
              <div className="error" role="alert">
                <p>{entry.error}</p>
                <button className="secondary" disabled={busy} onClick={() => send(entry)}>
                  Повторить отправку
                </button>
              </div>
            )}
          </div>
        ))}
      </section>

      <textarea
        rows={4}
        value={text}
        placeholder="Ваш ответ клиенту"
        onChange={(e) => setText(e.target.value)}
      />
      <div className="actions">
        <button className="primary" disabled={busy || !text.trim()} onClick={submitNew}>Отправить</button>
        <button className="secondary" onClick={() => navigate({ page: 'lesson', id: lessonId })}>
          Вернуться к уроку
        </button>
      </div>
    </>
  );
}
