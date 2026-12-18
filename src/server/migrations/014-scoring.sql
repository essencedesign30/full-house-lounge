CREATE TABLE scoring_rules (
 scope TEXT PRIMARY KEY,
 formula TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE knockout_credits (
 event_id TEXT NOT NULL,
 victim TEXT NOT NULL,
 entry_no INTEGER NOT NULL,
 winner TEXT NOT NULL,
 PRIMARY KEY(victim,entry_no),
 CHECK(victim<>winner),
 FOREIGN KEY(event_id,victim) REFERENCES pilot_registrations(event_id,id),
 FOREIGN KEY(event_id,winner) REFERENCES pilot_registrations(event_id,id)
);
CREATE INDEX knockout_winners ON knockout_credits(event_id,winner);
