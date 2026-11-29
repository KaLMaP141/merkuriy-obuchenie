/** Главная страница оператора: проекты, курсы, баллы, уровень, достижения. */
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { MyProgress, Project } from '../types';
import type { Route } from '../App';

export function DashboardPage({ navigate }: { navigate: (r: Route) => void }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [progress, setProgress] = useState<MyProgress | null>(null);

  useEffect(() => {
    api<Project[]>('/projects').then(setProjects);
    api<MyProgress>('/progress/me').then(setProgress);
  }, []);

  return (
    <>
      {progress && (
        <section className="stats">
          <div className="card stat"><span className="muted">Баллы</span><strong>{progress.points}</strong></div>
          <div className="card stat"><span className="muted">Уровень</span><strong>{progress.level}</strong></div>
          <div className="card stat">
            <span className="muted">Достижения</span>
            <strong>{progress.achievements.length}</strong>
            {progress.achievements.map((a) => <small key={a.code}>{a.title}</small>)}
          </div>
        </section>
      )}

      {projects.map((project) => (
        <section key={project.id}>
          <h2>{project.title}</h2>
          <p className="muted">{project.description}</p>
          <div className="grid">
            {project.courses.map((course) => (
              <article key={course.id} className="card">
                <h3>{course.title}</h3>
                <p>{course.summary}</p>
                <div className="bar" aria-label={`Пройдено ${course.percent}%`}>
                  <div style={{ width: `${course.percent}%` }} />
                </div>
                <p className="muted">Пройдено: {course.percent}%</p>
                <button className="primary" onClick={() => navigate({ page: 'course', id: course.id })}>
                  {course.percent > 0 ? 'Продолжить обучение' : 'Начать обучение'}
                </button>
              </article>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
