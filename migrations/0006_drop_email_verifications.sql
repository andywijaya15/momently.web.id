-- 0006_drop_email_verifications.sql
-- Drop email_verifications table since auth uses Google OAuth exclusively

DROP TABLE IF EXISTS email_verifications;
