-- VORTEXGRAM - migration 0012_message_kinds (down)
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_kind_check;
ALTER TABLE messages ADD CONSTRAINT messages_kind_check CHECK (kind IN (
  'text','sticker','image','gif','video','audio','voice','file','poll','checklist','album'
));

ALTER TABLE scheduled DROP CONSTRAINT IF EXISTS scheduled_kind_check;
ALTER TABLE scheduled ADD CONSTRAINT scheduled_kind_check CHECK (kind IN (
  'text','sticker','image','gif','video','audio','voice','file','poll','checklist','album'
));
