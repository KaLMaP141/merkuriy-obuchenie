-- Схема базы данных учебного веб-приложения «Меркурий.Обучение»
-- PostgreSQL 16+. Соответствует ER-модели (рисунок 12 ВКР).

CREATE TABLE users (
    id            SERIAL PRIMARY KEY,
    employee_code VARCHAR(20)  NOT NULL UNIQUE,
    display_name  VARCHAR(150) NOT NULL,
    email         VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(200) NOT NULL,
    role          VARCHAR(20)  NOT NULL CHECK (role IN ('operator', 'mentor', 'admin')),
    mentor_id     INTEGER REFERENCES users (id),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE projects (
    id          SERIAL PRIMARY KEY,
    title       VARCHAR(200) NOT NULL,
    description TEXT         NOT NULL DEFAULT '',
    status      VARCHAR(20)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived'))
);

CREATE TABLE courses (
    id         SERIAL PRIMARY KEY,
    project_id INTEGER      NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    title      VARCHAR(200) NOT NULL,
    summary    TEXT         NOT NULL DEFAULT ''
);

-- Урок = учебный модуль: после правильного выполнения всех обязательных
-- заданий урока начисляется бонус за завершение модуля.
CREATE TABLE lessons (
    id          SERIAL PRIMARY KEY,
    course_id   INTEGER      NOT NULL REFERENCES courses (id) ON DELETE CASCADE,
    position    INTEGER      NOT NULL,
    title       VARCHAR(200) NOT NULL,
    content     TEXT         NOT NULL,
    ai_scenario TEXT,                       -- учебная ситуация для ИИ-тренажера
    UNIQUE (course_id, position)
);

CREATE TABLE questions (
    id             SERIAL PRIMARY KEY,
    lesson_id      INTEGER NOT NULL REFERENCES lessons (id) ON DELETE CASCADE,
    prompt         TEXT    NOT NULL,
    options        JSONB   NOT NULL,        -- массив вариантов ответа
    correct_option INTEGER NOT NULL,        -- индекс правильного варианта
    explanation    TEXT    NOT NULL DEFAULT '',
    is_required    BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE enrollments (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    course_id   INTEGER     NOT NULL REFERENCES courses (id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, course_id)
);

CREATE TABLE attempts (
    id           SERIAL PRIMARY KEY,
    attempt_key  UUID        NOT NULL UNIQUE,   -- идентификатор учебной операции от клиента
    user_id      INTEGER     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    question_id  INTEGER     NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
    answer       INTEGER     NOT NULL,
    is_correct   BOOLEAN     NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE progress (
    id                SERIAL PRIMARY KEY,
    user_id           INTEGER     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    course_id         INTEGER     NOT NULL REFERENCES courses (id) ON DELETE CASCADE,
    completed_lessons INTEGER     NOT NULL DEFAULT 0,
    total_lessons     INTEGER     NOT NULL DEFAULT 0,
    percent           INTEGER     NOT NULL DEFAULT 0 CHECK (percent BETWEEN 0 AND 100),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, course_id)
);

-- Журнал начислений. Ограничения UNIQUE исключают повторную награду
-- за одну попытку и за одно и то же задание / модуль.
CREATE TABLE point_transactions (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    attempt_id  INTEGER     NOT NULL REFERENCES attempts (id) ON DELETE CASCADE,
    reason      VARCHAR(20) NOT NULL CHECK (reason IN ('question', 'module')),
    source_id   INTEGER     NOT NULL,       -- id задания или урока
    points      INTEGER     NOT NULL CHECK (points > 0),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (attempt_id, reason),
    UNIQUE (user_id, reason, source_id)
);

CREATE TABLE achievements (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    code       VARCHAR(50)  NOT NULL,
    title      VARCHAR(200) NOT NULL,
    awarded_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (user_id, code)
);

CREATE TABLE ai_sessions (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    lesson_id  INTEGER     NOT NULL REFERENCES lessons (id) ON DELETE CASCADE,
    status     VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
    messages   JSONB       NOT NULL DEFAULT '[]'::jsonb,  -- история диалога
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_attempts_user_question ON attempts (user_id, question_id);
CREATE INDEX idx_users_mentor ON users (mentor_id);
