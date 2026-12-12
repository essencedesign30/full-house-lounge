ALTER TABLE attempts DROP CONSTRAINT IF EXISTS attempts_action_check;
ALTER TABLE attempts ADD CONSTRAINT attempts_action_check CHECK (length(action) BETWEEN 1 AND 64);
