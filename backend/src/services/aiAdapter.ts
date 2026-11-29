/**
 * Серверный адаптер языковой модели для ИИ-тренажера (FR-07, NFR-06).
 *
 * - ключ доступа хранится только на сервере и не попадает в браузер;
 * - текст оператора маскируется перед отправкой (maskPersonalData);
 * - ожидание одного запроса — 5 с, общий лимит — 15 с;
 * - один повтор после паузы 2 с при тайм-ауте, разрыве соединения,
 *   HTTP 429 (с учетом Retry-After) и HTTP 500/502/503/504;
 * - при HTTP 401/403 повтор не выполняется (ошибка настройки ключа);
 * - ответ обязан содержать поля feedback, errors, recommendations,
 *   иначе он отклоняется (таблица 22 ВКР, сценарии TC-07.1–TC-07.6).
 */
import { maskPersonalData, redactSecret } from './maskPersonalData';

export interface AiFeedback {
  feedback: string;
  errors: string[];
  recommendations: string[];
}

export interface AiRequest {
  scenario: string;
  instruction: string;
  operatorReply: string;
}

export interface AiClient {
  requestFeedback(request: AiRequest): Promise<AiFeedback>;
}

export type AiErrorCode =
  | 'AI_TIMEOUT'
  | 'AI_NETWORK'
  | 'AI_AUTH'
  | 'AI_RATE_LIMIT'
  | 'AI_UNAVAILABLE'
  | 'AI_BAD_RESPONSE';

export class AiServiceError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AiServiceError';
  }
}

/** Сообщения, которые видит оператор (без технических подробностей). */
export const AI_USER_MESSAGES: Record<AiErrorCode, string> = {
  AI_TIMEOUT: 'ИИ-тренажер отвечает слишком долго. Ваш ответ сохранен, повторите отправку позже.',
  AI_NETWORK: 'Нет связи с ИИ-тренажером. Ваш ответ сохранен, повторите отправку позже.',
  AI_AUTH: 'ИИ-тренажер временно недоступен. Администратор уже уведомлен.',
  AI_RATE_LIMIT: 'ИИ-тренажер временно перегружен. Повторите отправку через минуту.',
  AI_UNAVAILABLE: 'ИИ-тренажер временно недоступен. Учебные задания остаются доступными.',
  AI_BAD_RESPONSE: 'Не удалось обработать ответ ИИ-тренажера. Повторите отправку.',
};

const RETRYABLE_STATUSES = new Set([500, 502, 503, 504]);

export interface HttpAiClientOptions {
  apiUrl: string;
  apiKey: string;
  model: string;
  attemptTimeoutMs?: number;
  totalTimeoutMs?: number;
  retryDelayMs?: number;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const SYSTEM_PROMPT =
  'Ты наставник операторов контакт-центра ООО «Меркурий». Оцени реплику оператора ' +
  'по учебной инструкции: приветствие, порядок проверки информации, соблюдение ограничений. ' +
  'Ответь строго JSON-объектом с полями feedback (строка), errors (массив строк), ' +
  'recommendations (массив строк). Не выставляй баллы и не добавляй других полей.';

export function buildPrompt(request: AiRequest) {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content:
        `Учебная ситуация: ${request.scenario}\n` +
        `Инструкция: ${request.instruction}\n` +
        `Реплика оператора: ${maskPersonalData(request.operatorReply)}`,
    },
  ];
}

/** Проверка структуры ответа модели (сценарий TC-07.5). */
export function parseAiFeedback(raw: unknown): AiFeedback {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      throw new AiServiceError('AI_BAD_RESPONSE', 'Ответ модели не является JSON');
    }
  }
  const obj = value as Record<string, unknown> | null;
  const isStringArray = (v: unknown) =>
    Array.isArray(v) && v.every((item) => typeof item === 'string');

  if (
    !obj ||
    typeof obj !== 'object' ||
    typeof obj.feedback !== 'string' ||
    obj.feedback.trim() === '' ||
    !isStringArray(obj.errors) ||
    !isStringArray(obj.recommendations)
  ) {
    throw new AiServiceError(
      'AI_BAD_RESPONSE',
      'В ответе модели нет обязательных полей feedback, errors, recommendations',
    );
  }
  return {
    feedback: obj.feedback,
    errors: obj.errors as string[],
    recommendations: obj.recommendations as string[],
  };
}

export function createHttpAiClient(options: HttpAiClientOptions): AiClient {
  const attemptTimeoutMs = options.attemptTimeoutMs ?? 5000;
  const totalTimeoutMs = options.totalTimeoutMs ?? 15000;
  const retryDelayMs = options.retryDelayMs ?? 2000;
  const fetchFn = options.fetchFn ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = options.now ?? Date.now;

  async function callOnce(request: AiRequest, timeoutMs: number): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetchFn(options.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${options.apiKey}`,
        },
        body: JSON.stringify({
          model: options.model,
          messages: buildPrompt(request),
          response_format: { type: 'json_object' },
          temperature: 0.2,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async requestFeedback(request) {
      const startedAt = now();
      let lastError: AiServiceError | undefined;

      for (let attempt = 1; attempt <= 2; attempt++) {
        const remaining = totalTimeoutMs - (now() - startedAt);
        if (remaining <= 0) break;

        let delayBeforeRetry = retryDelayMs;
        let response: Response | undefined;
        try {
          response = await callOnce(request, Math.min(attemptTimeoutMs, remaining));
        } catch (error) {
          // Тайм-аут и разрыв соединения — временные сбои, допускают один повтор.
          lastError =
            (error as Error)?.name === 'AbortError'
              ? new AiServiceError('AI_TIMEOUT', 'Превышено время ожидания ответа')
              : new AiServiceError(
                  'AI_NETWORK',
                  redactSecret(`Ошибка соединения: ${(error as Error)?.message ?? error}`, options.apiKey),
                );
        }

        if (response) {
          if (response.ok) {
            let body: any;
            try {
              body = await response.json();
            } catch {
              throw new AiServiceError('AI_BAD_RESPONSE', 'Поврежденный JSON в ответе сервиса');
            }
            // Ошибка структуры ответа не повторяется: оценка блокируется.
            return parseAiFeedback(body?.choices?.[0]?.message?.content ?? body);
          }
          if (response.status === 401 || response.status === 403) {
            // Ошибка настройки ключа: повтор бесполезен, нужен администратор.
            throw new AiServiceError('AI_AUTH', `Сервис отклонил ключ доступа (HTTP ${response.status})`);
          }
          if (response.status === 429) {
            const retryAfter = Number(response.headers.get('Retry-After'));
            if (Number.isFinite(retryAfter) && retryAfter > 0) delayBeforeRetry = retryAfter * 1000;
            lastError = new AiServiceError('AI_RATE_LIMIT', 'Превышен лимит запросов (HTTP 429)');
          } else if (RETRYABLE_STATUSES.has(response.status)) {
            lastError = new AiServiceError('AI_UNAVAILABLE', `Сервис недоступен (HTTP ${response.status})`);
          } else {
            throw new AiServiceError('AI_UNAVAILABLE', `Неожиданный ответ сервиса (HTTP ${response.status})`);
          }
        }

        // Повтор выполняется один раз и только если укладывается в общий лимит.
        const elapsed = now() - startedAt;
        if (attempt === 1 && elapsed + delayBeforeRetry < totalTimeoutMs) {
          await sleep(delayBeforeRetry);
        } else {
          break;
        }
      }

      throw lastError ?? new AiServiceError('AI_TIMEOUT', 'Превышен общий лимит ожидания');
    },
  };
}

/**
 * Тестовая замена внешнего сервиса (AI_MODE=mock). Проверяет реплику
 * по правилам учебной инструкции без обращения к сети, что позволяет
 * демонстрировать вертикальный срез и запускать тесты офлайн.
 */
export function createMockAiClient(): AiClient {
  return {
    async requestFeedback({ operatorReply }) {
      const text = maskPersonalData(operatorReply).toLowerCase();
      const errors: string[] = [];
      const recommendations: string[] = [];

      if (!/(здравствуйте|добрый (день|вечер|утро))/.test(text)) {
        errors.push('Нет стандартного приветствия.');
        recommendations.push('Начните со слов «Здравствуйте» или «Добрый день».');
      }
      if (!text.includes('меркурий')) {
        errors.push('Не названа компания.');
        recommendations.push('Назовите компанию: «Компания „Меркурий“».');
      }
      if (/(паспорт|номер карты|cvv|пин-код)/.test(text)) {
        errors.push('Запрошены данные, которые нельзя запрашивать по телефону.');
        recommendations.push('Для идентификации используйте номер договора.');
      }
      if (!/договор/.test(text)) {
        recommendations.push('Запросите номер договора для идентификации клиента.');
      }

      return {
        feedback:
          errors.length === 0
            ? 'Реплика соответствует стандарту обслуживания.'
            : 'В реплике есть отступления от стандарта обслуживания.',
        errors,
        recommendations,
      };
    },
  };
}
