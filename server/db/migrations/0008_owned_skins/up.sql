-- Paid-skin ownership, authoritative on the server. No purchase flow here:
-- ownership is granted out-of-band (test/admin data) and enforced by /api/skin.
ALTER TABLE users ADD COLUMN IF NOT EXISTS owned_skins JSONB NOT NULL DEFAULT '[]'::jsonb;
