-- 0004_invitation_enhancements.sql
-- Add slug_changed_count to enforce slug modification limit after publish (max 1x)

ALTER TABLE invitations ADD COLUMN slug_changed_count INTEGER NOT NULL DEFAULT 0;
