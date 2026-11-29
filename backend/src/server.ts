import { createApp } from './app';
import { config } from './config';
import { logger } from './services/logger';

createApp().listen(config.port, () => {
  logger.info(`Сервер «Меркурий.Обучение» запущен на порту ${config.port}, режим ИИ: ${config.ai.mode}`);
});
