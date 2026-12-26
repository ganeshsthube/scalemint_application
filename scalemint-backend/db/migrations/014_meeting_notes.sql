-- Preserve the detailed notes field used by the meeting history editor.
ALTER TABLE meetings
    ADD COLUMN IF NOT EXISTS notes TEXT;
