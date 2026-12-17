CREATE TABLE local_profiles (
 user_id TEXT PRIMARY KEY REFERENCES users(id),
 nickname TEXT NOT NULL, display_name TEXT NOT NULL
);
CREATE TABLE local_seats (
 registration_id TEXT PRIMARY KEY REFERENCES pilot_registrations(id),
 reentries INTEGER NOT NULL DEFAULT 0 CHECK(reentries>=0),
 rebuy INTEGER NOT NULL DEFAULT 0 CHECK(rebuy>=0),
 addon INTEGER NOT NULL DEFAULT 0 CHECK(addon>=0),
 eliminated INTEGER UNIQUE
);
