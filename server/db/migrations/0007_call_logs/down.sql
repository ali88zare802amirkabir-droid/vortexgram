-- VORTEXGRAM - migration 0007_call_logs (down)
DROP INDEX IF EXISTS idx_call_logs_room;
DROP INDEX IF EXISTS idx_call_logs_callee;
DROP INDEX IF EXISTS idx_call_logs_caller;
DROP TABLE IF EXISTS call_logs;
