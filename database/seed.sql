-- Тестовые данные вертикального среза (раздел 2.3 ВКР).
-- Пароль всех учетных записей: Merkuriy2026!
-- Хеш получен командой: npm run seed:hash -- 'Merkuriy2026!' (backend/scripts/hash-password.ts).

INSERT INTO users (id, employee_code, display_name, email, password_hash, role, mentor_id) VALUES
 (1, 'ADM-001', 'Администратор системы', 'admin@merkuriy.local',    'scrypt$2f0ea46ca7450d48bbc03fd441ea44e4$a11d80e9c02368b402e5040ee29fe622d67e80183bf13886c9007b205642291dfff946b21fbbad1ef58f3ce647d8f712f9eb13a25b518405d65ed4314133282a', 'admin',    NULL),
 (2, 'MNT-001', 'Наставник Смирнова А.', 'mentor@merkuriy.local',   'scrypt$2f0ea46ca7450d48bbc03fd441ea44e4$a11d80e9c02368b402e5040ee29fe622d67e80183bf13886c9007b205642291dfff946b21fbbad1ef58f3ce647d8f712f9eb13a25b518405d65ed4314133282a', 'mentor',   NULL),
 (3, 'OPR-001', 'Оператор Иванов П.',    'operator@merkuriy.local', 'scrypt$2f0ea46ca7450d48bbc03fd441ea44e4$a11d80e9c02368b402e5040ee29fe622d67e80183bf13886c9007b205642291dfff946b21fbbad1ef58f3ce647d8f712f9eb13a25b518405d65ed4314133282a', 'operator', 2),
 (4, 'OPR-002', 'Оператор Петрова Е.',   'operator2@merkuriy.local','scrypt$2f0ea46ca7450d48bbc03fd441ea44e4$a11d80e9c02368b402e5040ee29fe622d67e80183bf13886c9007b205642291dfff946b21fbbad1ef58f3ce647d8f712f9eb13a25b518405d65ed4314133282a', 'operator', NULL);
SELECT setval('users_id_seq', 4);

INSERT INTO projects (id, title, description) VALUES
 (1, 'Обработка входящих обращений', 'Подготовка операторов первой линии контакт-центра');
SELECT setval('projects_id_seq', 1);

INSERT INTO courses (id, project_id, title, summary) VALUES
 (1, 1, 'Стандарт обслуживания входящего звонка', 'Приветствие, идентификация клиента, проверка состояния услуги');
SELECT setval('courses_id_seq', 1);

INSERT INTO lessons (id, course_id, position, title, content, ai_scenario) VALUES
 (1, 1, 1, 'Приветствие и идентификация клиента',
  'Оператор начинает разговор со стандартного приветствия: называет компанию и свое имя. '
  'Затем уточняет, как обращаться к клиенту, и запрашивает номер договора. '
  'Паспортные данные и полный номер банковской карты по телефону не запрашиваются.',
  'Клиент звонит и сообщает, что у него не работает интернет. Поприветствуйте клиента и начните идентификацию.');
SELECT setval('lessons_id_seq', 1);

INSERT INTO questions (id, lesson_id, prompt, options, correct_option, explanation) VALUES
 (1, 1, 'С чего оператор начинает разговор?',
  '["Сразу спрашивает номер договора", "Называет компанию и свое имя", "Просит описать проблему"]', 1,
  'Стандарт требует начинать со приветствия с названием компании и имени оператора.'),
 (2, 1, 'Какие данные НЕ запрашиваются по телефону?',
  '["Номер договора", "Имя клиента", "Полный номер банковской карты"]', 2,
  'Полный номер карты по телефону не запрашивается.');
SELECT setval('questions_id_seq', 2);

INSERT INTO enrollments (user_id, course_id) VALUES (3, 1), (4, 1);
INSERT INTO progress (user_id, course_id, completed_lessons, total_lessons, percent) VALUES
 (3, 1, 0, 1, 0), (4, 1, 0, 1, 0);
