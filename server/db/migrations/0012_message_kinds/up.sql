-- VORTEXGRAM - migration 0012_message_kinds (up)
-- The runtime accepts location and contact messages (and writes system rows when
-- a message is pinned). The original CHECK constraints predate those kinds, so
-- every saveDB() after such a message rolled back and nothing was persisted.
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_kind_check;
ALTER TABLE messages ADD CONSTRAINT messages_kind_check CHECK (kind IN (
  'text','sticker','image','gif','video','audio','voice','file','poll','checklist','album','location','contact','system'
));

ALTER TABLE scheduled DROP CONSTRAINT IF EXISTS scheduled_kind_check;
ALTER TABLE scheduled ADD CONSTRAINT scheduled_kind_check CHECK (kind IN (
  'text','sticker','image','gif','video','audio','voice','file','poll','checklist','album','location','contact','system'
));
