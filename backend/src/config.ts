/** Параметры запуска берутся из переменных окружения (см. .env.example). */
export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://merkuriy:merkuriy@localhost:5432/merkuriy',
  sessionSecret: process.env.SESSION_SECRET ?? 'dev-only-secret-change-me',
  ai: {
    mode: (process.env.AI_MODE ?? 'mock') as 'mock' | 'http',
    apiUrl: process.env.AI_API_URL ?? '',
    apiKey: process.env.AI_API_KEY ?? '',
    model: process.env.AI_MODEL ?? '',
  },
};
