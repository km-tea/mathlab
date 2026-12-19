-- Neon SQL Editor에서 한 번 실행하세요.
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student',
  group_id INT,                       -- 추후 3~4명 협동 모둠용
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS players (
  user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS answers (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  unit TEXT, level INT, question TEXT, picked TEXT, answer TEXT, correct BOOLEAN,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS answers_user ON answers(user_id, id DESC);

-- 한 번 나온 문제를 학생별로 기억 (다시 나오지 않게)
CREATE TABLE IF NOT EXISTS seen (
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  h TEXT NOT NULL,
  PRIMARY KEY (user_id, h)
);
