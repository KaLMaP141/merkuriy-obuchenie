/**
 * Программа проверки вертикального среза (раздел 2.3 ВКР, таблица 19).
 * Выполняет полный сценарий через HTTP API запущенного сервера и выводит протокол.
 *
 * Запуск (сервер и PostgreSQL с database/seed.sql должны быть запущены):
 *   npm run check:slice
 *   BASE_URL=http://localhost:3000 npm run check:slice
 *
 * Для повторного прогона базу нужно пересоздать из schema.sql и seed.sql.
 */
import { randomUUID } from 'node:crypto';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000';
const PASSWORD = 'Merkuriy2026!';

interface Row { step: string; expected: string; actual: string; ok: boolean }
const protocol: Row[] = [];

async function call(method: string, path: string, token?: string, body?: unknown) {
  const response = await fetch(`${BASE_URL}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: (await response.json().catch(() => ({}))) as any };
}

function check(step: string, expected: string, actual: string, ok: boolean) {
  protocol.push({ step, expected, actual, ok });
}

async function login(email: string) {
  const r = await call('POST', '/auth/login', undefined, { email, password: PASSWORD });
  return { status: r.status, token: r.data.token as string, role: r.data.user?.role as string };
}

async function main() {
  // 1. Вход оператора
  const op = await login('operator@merkuriy.local');
  check('Вход оператора', 'HTTP 200, роль operator', `HTTP ${op.status}, роль ${op.role}`, op.status === 200 && op.role === 'operator');

  const badLogin = await call('POST', '/auth/login', undefined, { email: 'operator@merkuriy.local', password: 'wrong' });
  check('Вход с неверным паролем', 'HTTP 401', `HTTP ${badLogin.status}`, badLogin.status === 401);

  // 2. Назначенные курсы
  const projects = await call('GET', '/projects', op.token);
  const courseId = projects.data[0]?.courses[0]?.id;
  check('Список проектов оператора', 'Назначенный курс', `HTTP ${projects.status}, курсов: ${projects.data[0]?.courses.length ?? 0}`, projects.status === 200 && courseId === 1);

  // 3. Урок
  const lesson = await call('GET', '/lessons/1', op.token);
  const [q1, q2] = lesson.data.questions ?? [];
  check('Открытие урока', 'Инструкция и 2 задания', `HTTP ${lesson.status}, заданий: ${lesson.data.questions?.length}`, lesson.status === 200 && lesson.data.questions?.length === 2);
  check('Правильные ответы не передаются в браузер', 'Нет поля correct_option', 'correct_option' in (q1 ?? {}) ? 'Поле есть' : 'Поля нет', !('correct_option' in (q1 ?? {})));

  // 4–5. Ответы и баллы
  const wrong = await call('POST', '/attempts', op.token, { attemptKey: randomUUID(), questionId: q1.id, answer: 0 });
  check('Отправка неправильного ответа', '0 баллов', `${wrong.data.reward?.totalPoints} баллов`, wrong.status === 201 && wrong.data.reward.totalPoints === 0);

  const key1 = randomUUID();
  const first = await call('POST', '/attempts', op.token, { attemptKey: key1, questionId: q1.id, answer: 1 });
  check('Первое правильное выполнение', '10 баллов', `${first.data.reward?.totalPoints} баллов`, first.data.reward?.totalPoints === 10);

  const sameKey = await call('POST', '/attempts', op.token, { attemptKey: key1, questionId: q1.id, answer: 1 });
  check('Повтор запроса с тем же идентификатором', 'Без нового начисления', `+${sameKey.data.reward?.totalPoints}, duplicate=${sameKey.data.duplicate}, баланс ${sameKey.data.balance}`, sameKey.data.duplicate === true && sameKey.data.balance === 10);

  const again = await call('POST', '/attempts', op.token, { attemptKey: randomUUID(), questionId: q1.id, answer: 1 });
  check('Повторное правильное выполнение', 'Без дополнительных баллов', `+${again.data.reward?.totalPoints}, баланс ${again.data.balance}`, again.data.reward?.totalPoints === 0 && again.data.balance === 10);

  const second = await call('POST', '/attempts', op.token, { attemptKey: randomUUID(), questionId: q2.id, answer: 2 });
  check('Завершение двух обязательных заданий', '10 + 50 баллов за модуль', `${second.data.reward?.questionPoints} + ${second.data.reward?.modulePoints}`, second.data.reward?.questionPoints === 10 && second.data.reward?.modulePoints === 50);
  check('Итоговый игровой баланс', '70 баллов', `${second.data.balance} баллов`, second.data.balance === 70);

  // 6. ИИ-тренажер (тестовая замена сервиса, AI_MODE=mock)
  const aiSession = await call('POST', '/ai/sessions', op.token, { lessonId: 1 });
  const msgId = randomUUID();
  const reply = 'Здравствуйте! Компания «Меркурий», меня зовут Павел. Назовите номер договора. Мой телефон +7 912 345-67-89.';
  const ai = await call('POST', `/ai/sessions/${aiSession.data.id}/messages`, op.token, { clientMessageId: msgId, text: reply });
  const fields = ['feedback', 'errors', 'recommendations'].every((f) => f in (ai.data.feedback ?? {}));
  check('Ответ ИИ-тренажера', 'Поля feedback, errors, recommendations', `HTTP ${ai.status}, поля ${fields ? 'есть' : 'отсутствуют'}`, ai.status === 200 && fields);
  check('Обработка учебного текста', 'Маскирование телефона', ai.data.text?.includes('[телефон скрыт]') ? 'Телефон скрыт' : 'Телефон не скрыт', !!ai.data.text?.includes('[телефон скрыт]'));

  const aiRepeat = await call('POST', `/ai/sessions/${aiSession.data.id}/messages`, op.token, { clientMessageId: msgId, text: reply });
  check('Повторная отправка реплики', 'Без дублирования в истории', `duplicate=${aiRepeat.data.duplicate}`, aiRepeat.data.duplicate === true);

  // 7. Прогресс после повторного входа
  const op2 = await login('operator@merkuriy.local');
  const progress = await call('GET', '/progress/me', op2.token);
  check('Учебный прогресс после повторного входа', '100%, 70 баллов', `${progress.data.courses?.[0]?.percent}%, ${progress.data.points} баллов`, progress.data.courses?.[0]?.percent === 100 && progress.data.points === 70);
  check('Достижение за модуль', '«Первый модуль пройден»', progress.data.achievements?.[0]?.title ?? 'нет', progress.data.achievements?.length === 1);

  // 8. Права доступа
  const mentor = await login('mentor@merkuriy.local');
  const report = await call('GET', '/mentor/results', mentor.token);
  const ivanov = report.data.find?.((r: any) => r.user_id === 3);
  check('Запрос отчета наставника', 'Только закрепленный оператор', `HTTP ${report.status}, строк: ${report.data.length}, баллы ${ivanov?.points}`, report.status === 200 && report.data.length === 1 && ivanov?.points === 70);

  const foreign = await call('GET', '/mentor/results/4', mentor.token);
  check('Наставник запрашивает чужого оператора', 'Отказ, HTTP 403', `HTTP ${foreign.status}`, foreign.status === 403);

  const opReport = await call('GET', '/mentor/results', op2.token);
  check('Доступ оператора к отчету наставника', 'Отказ, HTTP 403', `HTTP ${opReport.status}`, opReport.status === 403);

  const opProject = await call('POST', '/projects', op2.token, { title: 'Тест' });
  check('Оператор создает проект (TC-02)', 'Отказ, HTTP 403', `HTTP ${opProject.status}`, opProject.status === 403);

  const noToken = await call('GET', '/progress/me');
  check('Запрос без сессии', 'HTTP 401', `HTTP ${noToken.status}`, noToken.status === 401);

  // Протокол
  console.log(`Протокол проверки вертикального среза, ${new Date().toISOString()}, ${BASE_URL}`);
  console.table(protocol.map((r) => ({ Проверка: r.step, Ожидается: r.expected, Получено: r.actual, Итог: r.ok ? 'OK' : 'ОШИБКА' })));
  const failed = protocol.filter((r) => !r.ok).length;
  console.log(`Итого: ${protocol.length - failed} из ${protocol.length} проверок пройдено`);
  console.log(JSON.stringify(protocol));
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
