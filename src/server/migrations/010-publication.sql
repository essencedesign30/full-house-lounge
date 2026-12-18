ALTER TABLE pilot_events ADD COLUMN published_at TEXT;
UPDATE pilot_events SET published_at=finished_at WHERE finished_at IS NOT NULL;
