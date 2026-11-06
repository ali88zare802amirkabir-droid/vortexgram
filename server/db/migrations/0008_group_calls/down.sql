-- VORTEXGRAM - migration 0008_group_calls (down)
DROP INDEX IF EXISTS idx_group_call_logs_starter;
DROP INDEX IF EXISTS idx_group_call_logs_group;
DROP TABLE IF EXISTS group_call_logs;
