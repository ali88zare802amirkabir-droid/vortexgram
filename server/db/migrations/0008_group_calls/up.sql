-- VORTEXGRAM - migration 0008_group_calls (up)
-- Group voice call history + active call state support.
CREATE TABLE IF NOT EXISTS group_call_logs (
  id              TEXT PRIMARY KEY,
  group_id        TEXT NOT NULL,
  starter         TEXT NOT NULL,
  started_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at        TIMESTAMPTZ,
  duration_ms     INTEGER,
  peak_participants INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'completed', -- completed | ended_by_admin | cancelled
  livekit_room    TEXT,
  CONSTRAINT group_call_logs_group_fk FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
  CONSTRAINT group_call_logs_starter_fk FOREIGN KEY (starter) REFERENCES users(username)
);
CREATE INDEX IF NOT EXISTS idx_group_call_logs_group ON group_call_logs(group_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_group_call_logs_starter ON group_call_logs(starter, started_at DESC);
