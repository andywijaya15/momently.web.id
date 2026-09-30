#!/usr/bin/env bash
set -e

PORT=8787
BASE_URL="http://localhost:${PORT}"
COOKIE_JAR="/tmp/momently_phase6_cookies.txt"
ADMIN_COOKIE_JAR="/tmp/momently_phase6_admin_cookies.txt"
rm -f "$COOKIE_JAR" "$ADMIN_COOKIE_JAR"

app_curl() {
  curl -H "Host: app.momently.web.id" -H "X-Forwarded-Host: app.momently.web.id" "$@"
}

pub_curl() {
  local host="$1"
  shift
  curl -H "Host: ${host}" -H "X-Forwarded-Host: ${host}" "$@"
}

echo "=== 1. Setup Test Users & Auth ==="
# User regular terverifikasi
npx wrangler d1 execute DB --local --command "
INSERT OR REPLACE INTO users (id, name, email, password_hash, role, email_verified_at, created_at)
VALUES
('user_p6', 'User Phase6', 'p6@example.com', 'dummy_hash', 'user', '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z'),
('user_p6_unverified', 'User Unverified', 'unverified@example.com', 'dummy_hash', 'user', NULL, '2026-09-30T00:00:00Z'),
('user_admin_p6', 'Admin Phase6', 'andykevonata@gmail.com', 'dummy_hash', 'admin', '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z');

DELETE FROM sessions WHERE user_id IN ('user_p6', 'user_p6_unverified', 'user_admin_p6');
INSERT INTO sessions (id, user_id, expires_at, created_at)
VALUES
('ca076dfaba830a93c5d5f4d1f1ee78700350aad00309ef6f3d4b1e2962c97b2b', 'user_p6', '2026-10-30T00:00:00Z', '2026-09-30T00:00:00Z'),
('e12db373098b0936e5441a7e6465dd1e5db5fcd32d344c3e14b9ace5b8ede463', 'user_p6_unverified', '2026-10-30T00:00:00Z', '2026-09-30T00:00:00Z'),
('7612e5cca690c1a9cf63d70ceee874f2f0771afd272a165b63481f94ddeb1006', 'user_admin_p6', '2026-10-30T00:00:00Z', '2026-09-30T00:00:00Z');

DELETE FROM invitations WHERE user_id IN ('user_p6', 'user_p6_unverified');
" > /dev/null 2>&1

echo "Host: app.momently.web.id" > /dev/null

echo "=== 2. Enforce Publish Free: Email Belum Terverifikasi Ditolak ==="
# Buat draft untuk user unverified
DRAFT_UNVERIFIED_ID=$(npx wrangler d1 execute DB --local --command "
INSERT INTO invitations (id, user_id, template_id, slug, title, plan, status, created_at)
VALUES ('inv_unverified', 'user_p6_unverified', 'tpl_elegan_01', 'draft-unverified', 'Draft Unverified', 'free', 'draft', '2026-09-30T00:00:00Z');
SELECT id FROM invitations WHERE id='inv_unverified';
")

RES_PUB_UNVERIFIED=$(app_curl -s -X POST "${BASE_URL}/api/invitations/inv_unverified/publish" \
  -H "Cookie: momently_session=token_unverified_p6")

echo "Unverified publish response: $RES_PUB_UNVERIFIED"
if echo "$RES_PUB_UNVERIFIED" | grep -q "EMAIL_UNVERIFIED"; then
  echo "✅ Unverified email user correctly blocked from publishing."
else
  echo "❌ Unverified email check failed!"
  exit 1
fi

echo -e "\n=== 3. Enforce Publish Free: Maks 1 Undangan Free Aktif ==="
# Buat dan publikasikan undangan free pertama
npx wrangler d1 execute DB --local --command "
INSERT INTO invitations (id, user_id, template_id, slug, title, plan, status, created_at)
VALUES
('inv_free_1', 'user_p6', 'tpl_elegan_01', 'acara-pertama', 'Acara Pertama', 'free', 'draft', '2026-09-30T00:00:00Z'),
('inv_free_2', 'user_p6', 'tpl_elegan_01', 'acara-kedua', 'Acara Kedua', 'free', 'draft', '2026-09-30T00:00:00Z');
" > /dev/null 2>&1

PUB1_RES=$(app_curl -s -X POST "${BASE_URL}/api/invitations/inv_free_1/publish" \
  -H "Cookie: momently_session=token_user_p6")
echo "Publish 1: $PUB1_RES"
if echo "$PUB1_RES" | grep -q '"status":"active"'; then
  echo "✅ First free invitation published successfully."
else
  echo "❌ First free publish failed!"
  exit 1
fi

# Coba publikasikan undangan free kedua (harus ditolak)
PUB2_RES=$(app_curl -s -X POST "${BASE_URL}/api/invitations/inv_free_2/publish" \
  -H "Cookie: momently_session=token_user_p6")
echo "Publish 2: $PUB2_RES"
if echo "$PUB2_RES" | grep -q "FREE_PUBLISH_LIMIT"; then
  echo "✅ Second free invitation publish blocked (max 1 active free)."
else
  echo "❌ Second free publish limit was not enforced!"
  exit 1
fi

echo -e "\n=== 4. Enforce Fitur Terkunci untuk Free (Music, Amplop, Export CSV) ==="
# 4a. Cek ekspor CSV ditolak untuk free
CSV_RES=$(app_curl -s -w "\nHTTP_STATUS:%{http_code}" "${BASE_URL}/api/invitations/inv_free_1/export-csv" \
  -H "Cookie: momently_session=token_user_p6")
echo "CSV Export (Free): $CSV_RES"
if echo "$CSV_RES" | grep -q "FEATURE_LOCKED" && echo "$CSV_RES" | grep -q "HTTP_STATUS:403"; then
  echo "✅ CSV Export correctly locked for free plan (403 FEATURE_LOCKED)."
else
  echo "❌ CSV Export locking failed!"
  exit 1
fi

# 4b. Cek amplop digital ditolak untuk free
GIFT_RES=$(app_curl -s -X POST "${BASE_URL}/api/invitations/inv_free_1/gifts" \
  -H "Cookie: momently_session=token_user_p6" \
  -H "Content-Type: application/json" \
  -d '{"bank_name":"BCA","account_number":"123456"}')
echo "Gift Account (Free): $GIFT_RES"
if echo "$GIFT_RES" | grep -q "FEATURE_LOCKED"; then
  echo "✅ Gift account correctly locked for free plan (403 FEATURE_LOCKED)."
else
  echo "❌ Gift account locking failed!"
  exit 1
fi

# 4c. Cek musik ditolak untuk free
MUSIC_RES=$(app_curl -s -X POST "${BASE_URL}/api/invitations/inv_free_1/music" \
  -H "Cookie: momently_session=token_user_p6")
echo "Music Upload (Free): $MUSIC_RES"
if echo "$MUSIC_RES" | grep -q "FEATURE_LOCKED"; then
  echo "✅ Music upload correctly locked for free plan (403 FEATURE_LOCKED)."
else
  echo "❌ Music upload locking failed!"
  exit 1
fi

echo -e "\n=== 5. Cron Harian: Auto-expire Undangan yang Lewat expires_at ==="
# Siapkan undangan yang expires_at dimajukan ke masa lalu (2 hari lalu, belum 30 hari)
npx wrangler d1 execute DB --local --command "
INSERT OR REPLACE INTO invitations (
  id, user_id, template_id, slug, title, event_date, plan, status, expires_at, created_at
) VALUES (
  'inv_cron_expire', 'user_p6', 'tpl_elegan_01', 'pesta-kedaluwarsa',
  'Pesta Kedaluwarsa', '2026-09-25', 'free', 'active', '2026-09-28T00:00:00Z', '2026-09-20T00:00:00Z'
);
" > /dev/null 2>&1

# Pastikan sebelum cron dijalankan, status masih active
PRE_STATUS=$(npx wrangler d1 execute DB --local --command "SELECT status FROM invitations WHERE id='inv_cron_expire';")
echo "Status sebelum cron: $PRE_STATUS"

# Jalankan cron harian via endpoint admin /api/cron/run
CRON_RES=$(app_curl -s -X POST "${BASE_URL}/api/cron/run" \
  -H "Cookie: momently_session=token_admin_p6")
echo "Cron run response: $CRON_RES"

# Verifikasi status di DB berubah menjadi 'expired'
POST_STATUS=$(npx wrangler d1 execute DB --local --command "SELECT status FROM invitations WHERE id='inv_cron_expire';")
echo "Status setelah cron: $POST_STATUS"
if echo "$POST_STATUS" | grep -q '"status": "expired"'; then
  echo "✅ Cron successfully updated expired invitation to status='expired'."
else
  echo "❌ Cron failed to expire invitation!"
  exit 1
fi

# Verifikasi halaman publik sekarang mengembalikan 410 "Masa Aktif Berakhir"
PAGE_EXPIRED=$(pub_curl "pesta-kedaluwarsa.momently.web.id" -s "${BASE_URL}/")
if echo "$PAGE_EXPIRED" | grep -q "Masa Aktif Berakhir"; then
  echo "✅ Public page returns 410 'Masa Aktif Berakhir' after auto-expire."
else
  echo "❌ Public page did not display expired message!"
  exit 1
fi

# Coba publish ulang undangan yang sudah expired (harus ditolak sesuai PRD)
TRY_REPUBLISH=$(app_curl -s -X POST "${BASE_URL}/api/invitations/inv_cron_expire/publish" \
  -H "Cookie: momently_session=token_user_p6")
echo "Try republish expired: $TRY_REPUBLISH"
if echo "$TRY_REPUBLISH" | grep -q "INVITATION_EXPIRED"; then
  echo "✅ Expired invitation cannot be published directly."
else
  echo "❌ Republish expired invitation was not blocked!"
  exit 1
fi

echo -e "\n=== 6. Cron: Pelepasan Slug Free Expired > 30 Hari ==="
# Siapkan undangan free expired 35 hari yang lalu
npx wrangler d1 execute DB --local --command "
INSERT OR REPLACE INTO invitations (
  id, user_id, template_id, slug, title, plan, status, expires_at, created_at
) VALUES (
  'inv_squatter', 'user_p6', 'tpl_elegan_01', 'slug-anti-squat',
  'Anti Squat Test', 'free', 'expired', '2026-08-01T00:00:00Z', '2026-07-15T00:00:00Z'
);
" > /dev/null 2>&1

# Jalankan cron harian lagi
CRON_RES2=$(app_curl -s -X POST "${BASE_URL}/api/cron/run" \
  -H "Cookie: momently_session=token_admin_p6")
echo "Cron run 2 response: $CRON_RES2"

# Cek slug di DB sudah di-rename menjadi 'released-...'
SQUAT_CHECK=$(npx wrangler d1 execute DB --local --command "SELECT slug FROM invitations WHERE id='inv_squatter';")
echo "Renamed slug: $SQUAT_CHECK"
if echo "$SQUAT_CHECK" | grep -q '"slug": "released-'; then
  echo "✅ Expired free slug successfully released after 30 days."
else
  echo "❌ Slug was not released!"
  exit 1
fi

# Cek bahwa slug 'slug-anti-squat' sekarang bisa dipakai kembali oleh undangan lain
CHECK_SLUG_AVAILABLE=$(app_curl -s "${BASE_URL}/api/invitations/check-slug?slug=slug-anti-squat" \
  -H "Cookie: momently_session=token_user_p6")
echo "Slug check availability: $CHECK_SLUG_AVAILABLE"
if echo "$CHECK_SLUG_AVAILABLE" | grep -q '"available":true'; then
  echo "✅ Released slug is now available again for registration!"
else
  echo "❌ Released slug is not available!"
  exit 1
fi

echo -e "\n=== 7. Perpanjangan Undangan Expired (Renew) ==="
# Perpanjang undangan 'inv_cron_expire'
RENEW_RES=$(app_curl -s -X POST "${BASE_URL}/api/invitations/inv_cron_expire/renew" \
  -H "Cookie: momently_session=token_user_p6")
echo "Renew response: $RENEW_RES"

if echo "$RENEW_RES" | grep -q '"status":"active"' && echo "$RENEW_RES" | grep -q '"plan":"paid"'; then
  echo "✅ Invitation renewed: status='active', plan='paid'."
else
  echo "❌ Renewal failed!"
  exit 1
fi

# Cek transaksi perpanjangan tercatat di database
TX_CHECK=$(npx wrangler d1 execute DB --local --command "SELECT type, amount, status FROM transactions WHERE invitation_id='inv_cron_expire';")
echo "Transaction record: $TX_CHECK"
if echo "$TX_CHECK" | grep -q '"type": "perpanjang"'; then
  echo "✅ Extension transaction properly recorded in DB."
else
  echo "❌ Transaction record missing!"
  exit 1
fi

# Cek halaman publik kembali aktif (200 OK)
PAGE_AFTER_RENEW=$(pub_curl "pesta-kedaluwarsa.momently.web.id" -s -w "\nHTTP_STATUS:%{http_code}" "${BASE_URL}/")
if echo "$PAGE_AFTER_RENEW" | grep -q "HTTP_STATUS:200" && echo "$PAGE_AFTER_RENEW" | grep -q "Pesta Kedaluwarsa"; then
  echo "✅ Public page is now active and accessible again after renewal!"
else
  echo "❌ Public page not active after renewal!"
  exit 1
fi

# Cek bahwa sekarang sebagai paket paid, fitur export CSV terbuka
PAID_CSV_RES=$(app_curl -s -w "\nHTTP_STATUS:%{http_code}" "${BASE_URL}/api/invitations/inv_cron_expire/export-csv" \
  -H "Cookie: momently_session=token_user_p6")
if echo "$PAID_CSV_RES" | grep -q "HTTP_STATUS:200" && echo "$PAID_CSV_RES" | grep -q "Nama Tamu"; then
  echo "✅ CSV Export unlocked and working for renewed paid invitation."
else
  echo "❌ CSV Export failed for paid invitation!"
  exit 1
fi

echo -e "\n🎉 ALL PHASE 6 TESTS PASSED CLEANLY! 🎉"
