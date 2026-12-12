-- Isolated pilot only. Never import live club records into these tables.
CREATE TABLE pilot_events (
  id TEXT PRIMARY KEY,
  rules_json TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 200),
  revision INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE pilot_registrations (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES pilot_events(id),
  player_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('pending','confirmed','cancelled')),
  attended INTEGER NOT NULL DEFAULT 0 CHECK (attended IN (0,1)),
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  CHECK (attended=0 OR status='confirmed'),
  UNIQUE (event_id,player_id)
);
CREATE TABLE pilot_audit (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  event_id TEXT NOT NULL REFERENCES pilot_events(id),
  target_id TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX pilot_audit_time ON pilot_audit(created_at);
