ALTER TABLE pilot_events ADD COLUMN finished_at TEXT;
CREATE UNIQUE INDEX pilot_registration_event ON pilot_registrations(event_id,id);
CREATE TABLE pilot_results (
 event_id TEXT NOT NULL,
 registration_id TEXT PRIMARY KEY,
 place INTEGER CHECK(place BETWEEN 1 AND 200),
 knockouts INTEGER CHECK(knockouts>=0),
 reentries INTEGER CHECK(reentries>=0),
 extra_chips INTEGER CHECK(extra_chips>=0),
 points100 INTEGER CHECK(points100>=0),
 updated_at TEXT NOT NULL,
 UNIQUE(event_id,place),
 FOREIGN KEY (event_id, registration_id) REFERENCES pilot_registrations(event_id,id)
);
