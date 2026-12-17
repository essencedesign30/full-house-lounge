CREATE TABLE local_notifications (
 id INTEGER PRIMARY KEY,
 event_id TEXT NOT NULL REFERENCES pilot_events(id),
 registration_id TEXT NOT NULL REFERENCES pilot_registrations(id),
 kind TEXT NOT NULL CHECK(kind IN ('confirm','start','seat','result')),
 body TEXT NOT NULL,
 created_at TEXT NOT NULL,
 delivery TEXT NOT NULL,
 target TEXT,
 reason TEXT,
 sent_at TEXT
);
CREATE INDEX local_notice_history ON local_notifications(event_id,registration_id,kind,id);
CREATE TABLE local_tournament_starts (
 event_id TEXT PRIMARY KEY REFERENCES pilot_events(id),
 started_at TEXT NOT NULL
);
