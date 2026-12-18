CREATE TABLE shared_clocks (
 event_id TEXT PRIMARY KEY REFERENCES pilot_events(id),
 state TEXT NOT NULL
);
