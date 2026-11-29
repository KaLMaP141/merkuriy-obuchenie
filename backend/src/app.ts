/** Сборка Express-приложения: маршруты API и обработка ошибок. */
import express, { type NextFunction, type Request, type Response } from 'express';
import { requireAuth } from './middleware/auth';
import { authRouter } from './routes/auth';
import { catalogRouter } from './routes/catalog';
import { attemptsRouter } from './routes/attempts';
import { progressRouter } from './routes/progress';
import { aiRouter } from './routes/ai';
import { mentorRouter } from './routes/mentor';
import { HttpError } from './services/access';
import { logger } from './services/logger';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api', requireAuth); // все остальные маршруты требуют сессии
  app.use('/api', catalogRouter);
  app.use('/api/attempts', attemptsRouter);
  app.use('/api/progress', progressRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/mentor', mentorRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Маршрут не найден' });
  });

  // Express 5 передает сюда ошибки async-обработчиков.
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.code, message: error.message });
      return;
    }
    logger.error('INTERNAL', (error as Error)?.stack ?? String(error));
    res.status(500).json({ error: 'INTERNAL', message: 'Внутренняя ошибка сервера' });
  });

  return app;
}
