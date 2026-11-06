-- VORTEXGRAM - migration 0009_message_entities (down)
DROP INDEX IF EXISTS idx_messages_entities;
ALTER TABLE messages DROP COLUMN IF EXISTS entities;
