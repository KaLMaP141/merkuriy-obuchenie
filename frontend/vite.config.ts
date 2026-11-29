import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Запросы /api проксируются на сервер Express (backend, порт 3000).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Разрешает открывать dev-сервер через GitHub Codespaces.
    allowedHosts: ['.app.github.dev'],
    proxy: { '/api': 'http://localhost:3000' },
  },
});
