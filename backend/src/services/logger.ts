/** Технический журнал: персональные данные и ключ ИИ-сервиса не записываются. */
import { config } from '../config';
import { maskPersonalData, redactSecret } from './maskPersonalData';

function clean(message: string): string {
  return redactSecret(maskPersonalData(message), config.ai.apiKey);
}

export const logger = {
  info(message: string) {
    console.log(`${new Date().toISOString()} INFO  ${clean(message)}`);
  },
  error(code: string, message: string) {
    console.error(`${new Date().toISOString()} ERROR [${code}] ${clean(message)}`);
  },
};
