-- VORTEXGRAM - migration 0011_self_destruct (down)
ALTER TABLE users DROP COLUMN IF EXISTS self_destruct;