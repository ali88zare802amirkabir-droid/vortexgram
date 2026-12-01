-- VORTEXGRAM - migration 0010_contact_details (down)
ALTER TABLE users DROP COLUMN IF EXISTS contact_details;