CREATE TABLE local_layouts (
 event_id TEXT PRIMARY KEY REFERENCES pilot_events(id),
 table_count INTEGER NOT NULL CHECK(table_count BETWEEN 1 AND 100),
 seats_per_table INTEGER NOT NULL CHECK(seats_per_table BETWEEN 2 AND 10),
 revision INTEGER NOT NULL
);
CREATE TABLE local_positions (
 event_id TEXT NOT NULL REFERENCES local_layouts(event_id),
 registration_id TEXT PRIMARY KEY,
 table_no INTEGER NOT NULL CHECK(table_no > 0),
 seat_no INTEGER NOT NULL CHECK(seat_no > 0),
 UNIQUE(event_id,table_no,seat_no),
 FOREIGN KEY(event_id,registration_id) REFERENCES pilot_registrations(event_id,id)
);
