-- VORTEXGRAM - migration 0011_self_destruct (up)
-- Per-viewer auto-delete timers for DM rooms: selfDestruct[roomId] = seconds.
ALTER TABLE users ADD COLUMN IF NOT EXISTS self_destruct JSONB DEFAULT '{}'::jsonb;