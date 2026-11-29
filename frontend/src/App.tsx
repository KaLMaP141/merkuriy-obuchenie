/** Корневой компонент: сессия пользователя, боковое меню и навигация. */
import { useState } from 'react';
import { setToken } from './api';
import type { User } from './types';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { CoursePage } from './pages/CoursePage';
import { LessonPage } from './pages/LessonPage';
import { TrainerPage } from './pages/TrainerPage';
import { MentorPage } from './pages/MentorPage';

export type Route =
  | { page: 'dashboard' }
  | { page: 'course'; id: number }
  | { page: 'lesson'; id: number }
  | { page: 'trainer'; lessonId: number }
  | { page: 'mentor' };

const TITLES: Record<Route['page'], string> = {
  dashboard: 'Главная',
  course: 'Курс',
  lesson: 'Учебный материал',
  trainer: 'ИИ-тренажер',
  mentor: 'Кабинет наставника',
};

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [route, setRoute] = useState<Route>({ page: 'dashboard' });

  if (!user) {
    return (
      <LoginPage
        onLogin={(u) => {
          setUser(u);
          setRoute(u.role === 'operator' ? { page: 'dashboard' } : { page: 'mentor' });
        }}
      />
    );
  }

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  return (
    <div className="layout">
      <nav className="sidebar" aria-label="Основное меню">
        <div className="brand">Меркурий.Обучение</div>
        {user.role === 'operator' && (
          <button className="nav-item" onClick={() => setRoute({ page: 'dashboard' })}>
            Мое обучение
          </button>
        )}
        {user.role !== 'operator' && (
          <button className="nav-item" onClick={() => setRoute({ page: 'mentor' })}>
            Результаты операторов
          </button>
        )}
        <button className="nav-item" onClick={logout}>
          Выйти
        </button>
      </nav>
      <div className="main">
        <header className="topbar">
          <h1>{TITLES[route.page]}</h1>
          <span className="muted">{user.displayName}</span>
        </header>
        <main className="content">
          {route.page === 'dashboard' && <DashboardPage navigate={setRoute} />}
          {route.page === 'course' && <CoursePage id={route.id} navigate={setRoute} />}
          {route.page === 'lesson' && <LessonPage id={route.id} navigate={setRoute} />}
          {route.page === 'trainer' && <TrainerPage lessonId={route.lessonId} navigate={setRoute} />}
          {route.page === 'mentor' && <MentorPage />}
        </main>
      </div>
    </div>
  );
}
