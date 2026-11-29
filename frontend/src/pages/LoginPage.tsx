import { useState, type FormEvent } from 'react';
import { api, ApiError, setToken } from '../api';
import type { User } from '../types';

export function LoginPage({ onLogin }: { onLogin: (user: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    try {
      const result = await api<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setToken(result.token);
      onLogin(result.user);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Сервер недоступен');
    }
  }

  return (
    <div className="login">
      <form className="card login-form" onSubmit={submit}>
        <h1>Меркурий.Обучение</h1>
        <label>
          Электронная почта
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        <label>
          Пароль
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" type="submit">Войти</button>
      </form>
    </div>
  );
}
