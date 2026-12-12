CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('player','manager','administrator','owner'))
);
CREATE TABLE IF NOT EXISTS attempts (
  user_id TEXT NOT NULL REFERENCES users(id),
  attempt_id TEXT NOT NULL,
  scenario_id TEXT NOT NULL,
  scenario_version INTEGER NOT NULL CHECK (scenario_version > 0),
  action TEXT NOT NULL CHECK (action IN ('fold','call')),
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, attempt_id)
);
CREATE INDEX IF NOT EXISTS attempts_user_created_idx ON attempts(user_id, created_at);
