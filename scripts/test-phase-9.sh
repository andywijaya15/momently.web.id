#!/usr/bin/env bash
set -e

BASE_URL="http://localhost:8787"
APP_HOST="app.momently.web.id"

app_curl() {
  curl -H "Host: ${APP_HOST}" -H "X-Forwarded-Host: ${APP_HOST}" "$@"
}

echo "=== 1. Setup Test User, Invitation, Views & RSVPs for Phase 9 ==="
npx wrangler d1 execute DB --local --command "
DELETE FROM users WHERE email = 'p9_user@example.com';
DELETE FROM invitations WHERE id = 'inv_p9_stats';
DELETE FROM rsvps WHERE invitation_id = 'inv_p9_stats';
DELETE FROM invitation_views WHERE invitation_id = 'inv_p9_stats';

INSERT INTO users (id, name, email, password_hash, role, email_verified_at, created_at)
VALUES ('user_p9', 'User P9 Stats', 'p9_user@example.com', '\$argon2id\$dummy', 'user', '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z');

-- SHA-256('token_user_p9') = 1d25d550cb32d936cd9b7c1e2ae5c12b1e6b6716d30d6d3797e166f9c6ff2278
INSERT INTO sessions (id, user_id, expires_at, created_at)
VALUES ('1d25d550cb32d936cd9b7c1e2ae5c12b1e6b6716d30d6d3797e166f9c6ff2278', 'user_p9', '2026-10-30T00:00:00Z', '2026-09-30T00:00:00Z');

INSERT INTO invitations (
  id, user_id, template_id, slug, title, event_date, plan, status, view_count, created_at
) VALUES (
  'inv_p9_stats', 'user_p9', 'tpl_elegan_01', 'p9-pesta-stats',
  'Pesta Statistik P9', '2026-11-20', 'free', 'active', 42, '2026-09-30T00:00:00Z'
);

INSERT INTO invitation_views (invitation_id, view_date, count)
VALUES 
('inv_p9_stats', '2026-09-29', 20),
('inv_p9_stats', '2026-09-30', 22);

-- Insert 3 RSVP entries:
-- 1) Hadir (2 orang)
-- 2) Hadir (3 orang)
-- 3) Tidak hadir (1 orang)
-- 4) Ragu (2 orang)
-- Total RSVPs = 4, Total Pax Hadir = 2 + 3 = 5, Hadir = 2, Tidak Hadir = 1, Ragu = 1
INSERT INTO rsvps (id, invitation_id, guest_name, attendance, total_people, message, is_hidden, created_at)
VALUES 
('rsvp_p9_1', 'inv_p9_stats', 'Keluarga Budi', 'hadir', 2, 'Selamat menempuh hidup baru!', 0, '2026-09-30T01:00:00Z'),
('rsvp_p9_2', 'inv_p9_stats', 'Sahabat Maya', 'hadir', 3, 'Semoga bahagia selalu!', 0, '2026-09-30T02:00:00Z'),
('rsvp_p9_3', 'inv_p9_stats', 'Om Dani', 'tidak_hadir', 1, 'Maaf belum bisa hadir, titip doa restu.', 0, '2026-09-30T03:00:00Z'),
('rsvp_p9_4', 'inv_p9_stats', 'Tante Rina', 'ragu', 2, 'Diupayakan hadir ya.', 0, '2026-09-30T04:00:00Z');
" > /dev/null 2>&1

AUTH_COOKIE="momently_session=token_user_p9"

echo "=== 2. Test API Statistik (GET /api/invitations/:id/stats) ==="
STATS_RES=$(app_curl -s -H "Cookie: ${AUTH_COOKIE}" "${BASE_URL}/api/invitations/inv_p9_stats/stats")
echo "Stats response: ${STATS_RES}"

# Verifikasi angka statistik cocok dengan data
TOTAL_VIEWS=$(echo "${STATS_RES}" | grep -o '"view_count":[0-9]*' | cut -d':' -f2)
TOTAL_RSVPS=$(echo "${STATS_RES}" | grep -o '"total_rsvps":[0-9]*' | cut -d':' -f2)
TOTAL_PAX=$(echo "${STATS_RES}" | grep -o '"total_pax":[0-9]*' | cut -d':' -f2)
COUNT_HADIR=$(echo "${STATS_RES}" | grep -o '"hadir":[0-9]*' | head -n1 | cut -d':' -f2)
COUNT_TIDAK=$(echo "${STATS_RES}" | grep -o '"tidak_hadir":[0-9]*' | cut -d':' -f2)
COUNT_RAGU=$(echo "${STATS_RES}" | grep -o '"ragu":[0-9]*' | cut -d':' -f2)

if [ "${TOTAL_VIEWS}" != "42" ]; then
  echo "❌ Expected total views 42, got ${TOTAL_VIEWS}"
  exit 1
fi
if [ "${TOTAL_RSVPS}" != "4" ]; then
  echo "❌ Expected total RSVPs 4, got ${TOTAL_RSVPS}"
  exit 1
fi
if [ "${TOTAL_PAX}" != "5" ]; then
  echo "❌ Expected total pax 5, got ${TOTAL_PAX}"
  exit 1
fi
if [ "${COUNT_HADIR}" != "2" ] || [ "${COUNT_TIDAK}" != "1" ] || [ "${COUNT_RAGU}" != "1" ]; then
  echo "❌ Attendance breakdown mismatch: hadir=${COUNT_HADIR}, tidak=${COUNT_TIDAK}, ragu=${COUNT_RAGU}"
  exit 1
fi
echo "✅ Statistics exactly match database RSVP and view counts!"

echo "=== 3. Test Moderasi: Sembunyikan Ucapan (Hide/Unhide) ==="
# Verifikasi ucapan tampil di halaman publik sebelum disembunyikan
PUB_HTML_1=$(curl -s -H "Host: p9-pesta-stats.momently.web.id" -H "X-Forwarded-Host: p9-pesta-stats.momently.web.id" "${BASE_URL}/")
if ! echo "${PUB_HTML_1}" | grep -q "Selamat menempuh hidup baru!"; then
  echo "❌ RSVP message not found on public invitation page!"
  exit 1
fi
echo "✅ RSVP message is visible on public invitation."

# Sembunyikan rsvp_p9_1
HIDE_RES=$(app_curl -s -X POST -H "Cookie: ${AUTH_COOKIE}" -H "Content-Type: application/json" -d '{"is_hidden":1}' "${BASE_URL}/api/invitations/inv_p9_stats/rsvps/rsvp_p9_1/hide")
echo "Hide response: ${HIDE_RES}"
if ! echo "${HIDE_RES}" | grep -q "berhasil disembunyikan"; then
  echo "❌ Failed to hide RSVP message!"
  exit 1
fi

# Verifikasi ucapan sekarang TIDAK muncul di halaman publik
PUB_HTML_2=$(curl -s -H "Host: p9-pesta-stats.momently.web.id" -H "X-Forwarded-Host: p9-pesta-stats.momently.web.id" "${BASE_URL}/")
if echo "${PUB_HTML_2}" | grep -q "Selamat menempuh hidup baru!"; then
  echo "❌ Hidden RSVP message still appears on public page!"
  exit 1
fi
echo "✅ Hidden RSVP message successfully removed from public display."

# Tampilkan kembali
UNHIDE_RES=$(app_curl -s -X POST -H "Cookie: ${AUTH_COOKIE}" -H "Content-Type: application/json" -d '{"is_hidden":0}' "${BASE_URL}/api/invitations/inv_p9_stats/rsvps/rsvp_p9_1/hide")
PUB_HTML_3=$(curl -s -H "Host: p9-pesta-stats.momently.web.id" -H "X-Forwarded-Host: p9-pesta-stats.momently.web.id" "${BASE_URL}/")
if ! echo "${PUB_HTML_3}" | grep -q "Selamat menempuh hidup baru!"; then
  echo "❌ Unhidden RSVP message failed to re-appear!"
  exit 1
fi
echo "✅ RSVP message successfully unhidden and restored."

echo "=== 4. Test Moderasi: Hapus Ucapan ==="
DEL_RSVP_RES=$(app_curl -s -X DELETE -H "Cookie: ${AUTH_COOKIE}" "${BASE_URL}/api/invitations/inv_p9_stats/rsvps/rsvp_p9_4")
echo "Delete RSVP response: ${DEL_RSVP_RES}"
if ! echo "${DEL_RSVP_RES}" | grep -q "berhasil dihapus"; then
  echo "❌ Failed to delete RSVP!"
  exit 1
fi

RSVP_COUNT_AFTER=$(npx wrangler d1 execute DB --local --command "SELECT count(*) as count FROM rsvps WHERE invitation_id = 'inv_p9_stats';" | grep -o '"count": [0-9]*' | cut -d' ' -f2)
if [ "${RSVP_COUNT_AFTER}" != "3" ]; then
  echo "❌ Expected 3 RSVPs remaining, got ${RSVP_COUNT_AFTER}"
  exit 1
fi
echo "✅ RSVP permanently deleted."

echo "=== 5. Test Export CSV (Gating Free vs Paid) ==="
CSV_FREE_RES=$(app_curl -s -i -H "Cookie: ${AUTH_COOKIE}" "${BASE_URL}/api/invitations/inv_p9_stats/export-csv")
if ! echo "${CSV_FREE_RES}" | grep -q "FEATURE_LOCKED"; then
  echo "❌ Free plan should not be able to export CSV!"
  exit 1
fi
echo "✅ CSV export properly blocked for Free plan (403 FEATURE_LOCKED)."

# Upgrade ke Paid
app_curl -s -X POST -H "Cookie: ${AUTH_COOKIE}" "${BASE_URL}/api/invitations/inv_p9_stats/instant-upgrade" > /dev/null

CSV_PAID_RES=$(app_curl -s -i -H "Cookie: ${AUTH_COOKIE}" "${BASE_URL}/api/invitations/inv_p9_stats/export-csv")
if ! echo "${CSV_PAID_RES}" | grep -q "Content-Type: text/csv"; then
  echo "❌ CSV export failed for Paid plan!"
  exit 1
fi
if ! echo "${CSV_PAID_RES}" | grep -q "Keluarga Budi"; then
  echo "❌ CSV content missing expected guest data!"
  exit 1
fi
echo "✅ CSV export successfully generated for Paid plan with full RSVP records."

echo "=== 6. Test UI Halaman RSVP & Statistik (/dashboard/invitations/:id/rsvps) ==="
UI_HTML=$(app_curl -s -H "Cookie: ${AUTH_COOKIE}" "${BASE_URL}/dashboard/invitations/inv_p9_stats/rsvps")
if ! echo "${UI_HTML}" | grep -q "Statistik & Konfirmasi Kehadiran"; then
  echo "❌ RSVP & Stats HTML dashboard page failed to render!"
  exit 1
fi
echo "✅ RSVP & Statistics management UI rendered successfully."

echo ""
echo "🎉 ALL PHASE 9 TESTS PASSED CLEANLY! 🎉"
