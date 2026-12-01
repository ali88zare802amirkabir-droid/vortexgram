-- VORTEXGRAM - migration 0009_avatar_gallery (down)
ALTER TABLE users DROP COLUMN IF EXISTS avatar_gallery;