-- VORTEXGRAM - migration 0009_avatar_gallery (up)
-- Stores the user's previous profile photos so the profile panel can show a real
-- full-screen gallery. Entries are durable upload URLs (/uploads/av-... or R2 URL).
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_gallery JSONB DEFAULT '[]'::jsonb;