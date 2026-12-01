-- VORTEXGRAM - migration 0010_contact_details (up)
-- Viewer-scoped contact metadata: contactDetails[viewer][target] = {firstName,lastName,note,privateNote}.
-- Stored on the viewer so the target never receives another user's private note.
ALTER TABLE users ADD COLUMN IF NOT EXISTS contact_details JSONB DEFAULT '{}'::jsonb;