import { describe, expect, it } from 'vitest';
import {
  AiServiceError,
  buildPrompt,
  createHttpAiClient,
  createMockAiClient,
  parseAiFeedback,
} from '../src/services/aiAdapter';

const request = {
  scenario: 'Клиент сообщает, что не работает интернет',
  instruction: 'Поприветствуйте клиента и запросите номер договора',
  operatorReply: 'Здравствуйте, компания «Меркурий», меня зовут Павел. Назовите номер договора.',
};

const validBody = {
  choices: [{ message: { content: JSON.stringify({ feedback: 'Хорошо', errors: [], recommendations: [] }) } }],
};

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

/** Тестовая замена внешнего сервиса: отдает заранее заданные ответы по очереди. */
function fakeService(responses: Array<() => Promise<Response>>) {
  let clock = 0;
  const calls: number[] = [];
  const pauses: number[] = [];
  const client = createHttpAiClient({
    apiUrl: 'https://ai.test/v1/chat/completions',
    apiKey: 'sk-secret-key',
    model: 'test-model',
    fetchFn: (async () => {
      calls.push(clock);
      const next = responses.shift();
      if (!next) throw new Error('лишний запрос');
      return next();
    }) as typeof fetch,
    sleep: async (ms) => {
      pauses.push(ms);
      clock += ms;
    },
    now: () => clock,
  });
  return { client, calls, pauses };
}

async function expectAiError(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((e) => e);
  expect(error).toBeInstanceOf(AiServiceError);
  expect(error.code).toBe(code);
  return error as AiServiceError;
}

describe('aiAdapter — обработка отказов внешнего ИИ-сервиса (таблица 22)', () => {
  it('корректный ответ возвращает feedback, errors, recommendations', async () => {
    const { client, calls } = fakeService([async () => json(200, validBody)]);
    await expect(client.requestFeedback(request)).resolves.toEqual({
      feedback: 'Хорошо', errors: [], recommendations: [],
    });
    expect(calls).toHaveLength(1);
  });

  it('TC-07.1: превышение времени ожидания — один повтор, затем AI_TIMEOUT', async () => {
    let calls = 0;
    const hang = (_url: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        calls++;
        init?.signal?.addEventListener('abort', () =>
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
        );
      });
    const client = createHttpAiClient({
      apiUrl: 'https://ai.test', apiKey: 'k', model: 'm',
      attemptTimeoutMs: 20, totalTimeoutMs: 200, retryDelayMs: 5,
      fetchFn: hang as typeof fetch,
    });
    await expectAiError(client.requestFeedback(request), 'AI_TIMEOUT');
    expect(calls).toBe(2);
  });

  it('TC-07.2: HTTP 401 — без повтора, ключ не попадает в сообщение', async () => {
    const { client, calls } = fakeService([async () => json(401, { error: 'invalid key sk-secret-key' })]);
    const error = await expectAiError(client.requestFeedback(request), 'AI_AUTH');
    expect(calls).toHaveLength(1);
    expect(error.message).not.toContain('sk-secret-key');
  });

  it('TC-07.3: HTTP 429 с Retry-After: 2 — повтор через 2 секунды', async () => {
    const { client, calls, pauses } = fakeService([
      async () => json(429, {}, { 'Retry-After': '2' }),
      async () => json(200, validBody),
    ]);
    await expect(client.requestFeedback(request)).resolves.toMatchObject({ feedback: 'Хорошо' });
    expect(pauses).toEqual([2000]);
    expect(calls).toEqual([0, 2000]);
  });

  it('TC-07.4: HTTP 503 дважды — ровно два запроса, затем AI_UNAVAILABLE', async () => {
    const { client, calls } = fakeService([async () => json(503, {}), async () => json(503, {})]);
    await expectAiError(client.requestFeedback(request), 'AI_UNAVAILABLE');
    expect(calls).toHaveLength(2);
  });

  it('TC-07.5: HTTP 200 без обязательных полей — AI_BAD_RESPONSE без повтора', async () => {
    const broken = { choices: [{ message: { content: '{"feedback": "ok"}' } }] };
    const { client, calls } = fakeService([async () => json(200, broken)]);
    await expectAiError(client.requestFeedback(request), 'AI_BAD_RESPONSE');
    expect(calls).toHaveLength(1);
  });

  it('TC-07.6: разрыв соединения — один повтор, затем AI_NETWORK', async () => {
    const fail = async () => {
      throw new TypeError('fetch failed');
    };
    const { client, calls } = fakeService([fail, fail]);
    await expectAiError(client.requestFeedback(request), 'AI_NETWORK');
    expect(calls).toHaveLength(2);
  });

  it('parseAiFeedback отклоняет поврежденный JSON', () => {
    expect(() => parseAiFeedback('{feedback:')).toThrow(AiServiceError);
  });

  it('в запрос к модели не попадают телефон и почта оператора', () => {
    const prompt = buildPrompt({ ...request, operatorReply: 'Перезвоню вам с +7 912 345-67-89, почта a@b.ru' });
    expect(prompt[1].content).not.toContain('912');
    expect(prompt[1].content).not.toContain('a@b.ru');
  });

  it('тестовая замена сервиса находит нарушения стандарта', async () => {
    const mock = createMockAiClient();
    const good = await mock.requestFeedback(request);
    expect(good.errors).toEqual([]);
    const bad = await mock.requestFeedback({ ...request, operatorReply: 'Алло. Продиктуйте номер карты.' });
    expect(bad.errors.length).toBeGreaterThanOrEqual(2);
  });
});
