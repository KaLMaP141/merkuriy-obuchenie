/** Кабинет наставника: результаты закрепленных операторов с фильтром. */
import { useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import type { MentorRow } from '../types';

export function MentorPage() {
  const [rows, setRows] = useState<MentorRow[]>([]);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api<MentorRow[]>('/mentor/results')
      .then(setRows)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Ошибка загрузки'));
  }, []);

  if (error) return <p className="error">{error}</p>;
  const visible = rows.filter((r) => r.display_name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <>
      <input placeholder="Фильтр по фамилии" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <table className="table">
        <thead>
          <tr>
            <th>Сотрудник</th><th>Курс</th><th>Пройдено</th><th>Баллы</th><th>Попытки</th><th>Последняя активность</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((r) => (
            <tr key={`${r.user_id}-${r.course_title}`}>
              <td>{r.display_name}</td>
              <td>{r.course_title}</td>
              <td>{r.percent}%</td>
              <td>{r.points}</td>
              <td>{r.attempts}</td>
              <td>{r.last_activity ? new Date(r.last_activity).toLocaleString('ru-RU') : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {visible.length === 0 && <p className="muted">Нет закрепленных операторов.</p>}
    </>
  );
}
