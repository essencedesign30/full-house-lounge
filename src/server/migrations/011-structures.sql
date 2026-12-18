CREATE TABLE tournament_structures (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, stages TEXT NOT NULL,
 revision INTEGER NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL REFERENCES users(id)
);
