-- VORTEXGRAM - migration 0007_call_logs (up)
-- Voice call history table: records every call attempt (not media).
CREATE TABLE IF NOT EXISTS call_logs (
  id           TEXT PRIMARY KEY,
  caller       TEXT NOT NULL,
  callee       TEXT NOT NULL,
  room_id      TEXT,
  started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at     TIMESTAMPTZ,
  duration_ms  INTEGER,
  status       TEXT NOT NULL DEFAULT 'missed', -- missed | declined | completed | busy
  livekit_room TEXT,
  CONSTRAINT call_logs_caller_fk FOREIGN KEY (caller) REFERENCES users(username),
  CONSTRAINT call_logs_callee_fk FOREIGN KEY (callee) REFERENCES users(username)
);
CREATE INDEX IF NOT EXISTS idx_call_logs_caller ON call_logs(caller, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_callee ON call_logs(callee, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_room   ON call_logs(room_id);
