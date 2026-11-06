-- VORTEXGRAM - migration 0009_message_entities (up)
-- Text formatting entities for messages (Telegram-like).
-- Stores formatting as structured data (type, offset, length) instead of HTML.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS entities JSONB;
-- entities: array of { type: string, offset: int, length: int, url?: string }
-- Allowed types: bold, italic, underline, strikethrough, spoiler, code, pre, blockquote, text_link, url
CREATE INDEX IF NOT EXISTS idx_messages_entities ON messages USING GIN (entities);
