-- 0007_drop_sessions.sql
-- Hapus tabel sessions karena sistem autentikasi beralih ke stateless JWT

DROP INDEX IF EXISTS idx_sessions_user_id;
DROP TABLE IF EXISTS sessions;
