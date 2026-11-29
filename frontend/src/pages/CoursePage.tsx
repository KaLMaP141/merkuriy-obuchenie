import { useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import type { Course } from '../types';
import type { Route } from '../App';

export function CoursePage({ id, navigate }: { id: number; navigate: (r: Route) => void }) {
  const [course, setCourse] = useState<Course | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Course>(`/courses/${id}`)
      .then(setCourse)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Ошибка загрузки'));
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!course) return <p className="muted">Загрузка…</p>;

  return (
    <>
      <h2>{course.title}</h2>
      <p>{course.summary}</p>
      <ol className="list">
        {course.lessons.map((lesson) => (
          <li key={lesson.id}>
            <button className="link" onClick={() => navigate({ page: 'lesson', id: lesson.id })}>
              {lesson.title}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}
