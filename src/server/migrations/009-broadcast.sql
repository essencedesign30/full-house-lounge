CREATE TABLE desktop_broadcast (
 single INTEGER PRIMARY KEY CHECK(single=1),
 viewer_key TEXT NOT NULL,
 event_id TEXT REFERENCES pilot_events(id),
 state TEXT
);
