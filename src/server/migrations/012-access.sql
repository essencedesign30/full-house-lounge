ALTER TABLE users ADD COLUMN role_revision INTEGER NOT NULL DEFAULT 0;
CREATE TABLE club_access_log (
 id TEXT PRIMARY KEY,
 actor TEXT NOT NULL REFERENCES users(id),
 account TEXT NOT NULL REFERENCES users(id),
 previous_role TEXT NOT NULL,
 next_role TEXT NOT NULL,
 changed_at TEXT NOT NULL
);
