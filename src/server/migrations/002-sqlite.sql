ALTER TABLE attempts RENAME TO attempts_v1;
CREATE TABLE attempts (
  user_id TEXT NOT NULL REFERENCES users(id),
  attempt_id TEXT NOT NULL,
  scenario_id TEXT NOT NULL,
  scenario_version INTEGER NOT NULL CHECK (scenario_version > 0),
  action TEXT NOT NULL CHECK (length(action) BETWEEN 1 AND 64),
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, attempt_id)
);
INSERT INTO attempts SELECT user_id,attempt_id,scenario_id,scenario_version,action,result_json,created_at FROM attempts_v1;
DROP TABLE attempts_v1;
CREATE INDEX IF NOT EXISTS attempts_user_created_idx ON attempts(user_id, created_at);
