#!/usr/bin/env bash
set -e

BASE_URL="http://localhost:8787"
APP_HOST="app.momently.web.id"

app_curl() {
  curl -H "Host: ${APP_HOST}" -H "X-Forwarded-Host: ${APP_HOST}" "$@"
}

echo "=== 1. Setup Test Users for Ownership & End-to-End Audit ==="
npx wrangler d1 execute DB --local --command "
DELETE FROM users WHERE email IN ('p10_usera@example.com', 'p10_userb@example.com', 'p10_admin@momently.web.id');
DELETE FROM invitations WHERE id IN ('inv_p10_a', 'inv_p10_retention_old', 'inv_p10_retention_recent');

INSERT INTO users (id, name, email, password_hash, role, email_verified_at, created_at)
VALUES 
('user_p10_a', 'User P10 A', 'p10_usera@example.com', '\$argon2id\$dummy', 'user', '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z'),
('user_p10_b', 'User P10 B', 'p10_userb@example.com', '\$argon2id\$dummy', 'user', '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z'),
('admin_p10', 'Admin P10', 'p10_admin@momently.web.id', '\$argon2id\$dummy', 'admin', '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z');

-- Hashed session tokens
INSERT INTO sessions (id, user_id, expires_at, created_at)
VALUES 
('9ba83fe24d875e97993a398967581093b6e3c790586548d7f2508a45ccbeb693', 'user_p10_a', '2026-10-30T00:00:00Z', '2026-09-30T00:00:00Z'),
('6715f9cc16e5125dd0dd5561e68d9e21a7cddd44cd2ca96d45367ac1336f19e4', 'user_p10_b', '2026-10-30T00:00:00Z', '2026-09-30T00:00:00Z'),
('b5c75417646cf27c6a85c05bc4b8aec4223475e89442759568735fbeb6a18519', 'admin_p10', '2026-10-30T00:00:00Z', '2026-09-30T00:00:00Z');

-- Undangan milik User A
INSERT INTO invitations (id, user_id, template_id, slug, title, event_date, plan, status, created_at)
VALUES ('inv_p10_a', 'user_p10_a', 'tpl_elegan_01', 'p10-a-acara', 'Acara User A', '2026-12-01', 'paid', 'active', '2026-09-30T00:00:00Z');
" > /dev/null 2>&1

COOKIE_A="momently_session=token_user_p10_a"
COOKIE_B="momently_session=token_user_p10_b"
COOKIE_ADMIN="momently_session=token_admin_p10"

echo "=== 2. Audit Ownership: User B Tidak Boleh Mengakses Data User A ==="
# User B mencoba fetch stats User A
ATTACK_STATS=$(app_curl -s -H "Cookie: ${COOKIE_B}" "${BASE_URL}/api/invitations/inv_p10_a/stats")
if ! echo "${ATTACK_STATS}" | grep -q "Undangan tidak ditemukan"; then
  echo "❌ Ownership breach: User B accessed User A stats!"
  exit 1
fi

# User B mencoba export CSV User A
ATTACK_CSV=$(app_curl -s -i -H "Cookie: ${COOKIE_B}" "${BASE_URL}/api/invitations/inv_p10_a/export-csv")
if ! echo "${ATTACK_CSV}" | grep -q "404 Not Found"; then
  echo "❌ Ownership breach: User B accessed User A CSV export!"
  exit 1
fi

# User B mencoba hapus undangan User A
ATTACK_DEL=$(app_curl -s -X DELETE -H "Cookie: ${COOKIE_B}" "${BASE_URL}/api/invitations/inv_p10_a")
if ! echo "${ATTACK_DEL}" | grep -q "Undangan tidak ditemukan"; then
  echo "❌ Ownership breach: User B was able to delete User A invitation!"
  exit 1
fi
echo "✅ Ownership strictly enforced: User B cannot view, export, or modify User A data."

echo "=== 3. Security Headers Audit ==="
HEADER_CHECK=$(app_curl -s -i "${BASE_URL}/")
for h in "x-content-type-options: nosniff" "referrer-policy: strict-origin-when-cross-origin" "x-frame-options: DENY"; do
  if ! echo "${HEADER_CHECK}" | grep -i -q "$h"; then
    echo "❌ Missing security header: $h"
    exit 1
  fi
done
echo "✅ Essential security headers present."

echo "=== 4. Test Halaman Terms & Privacy ==="
TERMS_RES=$(curl -s -i "${BASE_URL}/terms")
if ! echo "${TERMS_RES}" | grep -q "Syarat dan Ketentuan Layanan"; then
  echo "❌ Terms page failed to render!"
  exit 1
fi

PRIVACY_RES=$(curl -s -i "${BASE_URL}/privacy")
if ! echo "${PRIVACY_RES}" | grep -q "Kebijakan Privasi"; then
  echo "❌ Privacy page failed to render!"
  exit 1
fi
echo "✅ Terms of Service and Privacy Policy pages render successfully."

echo "=== 5. Kebijakan Retensi: Hapus Data RSVP 90 Hari Setelah Expired (Cron) ==="
# Siapkan 2 undangan kedaluwarsa:
# 1) inv_p10_retention_old: expired 95 hari lalu (2026-06-25) -> RSVP HARUS DIHAPUS
# 2) inv_p10_retention_recent: expired 10 hari lalu (2026-09-20) -> RSVP TIDAK DIHAPUS
npx wrangler d1 execute DB --local --command "
INSERT INTO invitations (id, user_id, template_id, slug, title, plan, status, expires_at, created_at)
VALUES 
('inv_p10_retention_old', 'user_p10_a', 'tpl_elegan_01', 'p10-retention-old', 'Acara Lama 95 Hari', 'free', 'expired', '2026-06-25T00:00:00Z', '2026-06-01T00:00:00Z'),
('inv_p10_retention_recent', 'user_p10_a', 'tpl_elegan_01', 'p10-retention-recent', 'Acara Baru 10 Hari', 'free', 'expired', '2026-09-20T00:00:00Z', '2026-09-01T00:00:00Z');

INSERT INTO rsvps (id, invitation_id, guest_name, attendance, total_people, message, created_at)
VALUES 
('rsvp_old_retention', 'inv_p10_retention_old', 'Tamu Lama', 'hadir', 2, 'Pesan lama', '2026-06-20T00:00:00Z'),
('rsvp_recent_retention', 'inv_p10_retention_recent', 'Tamu Baru', 'hadir', 1, 'Pesan baru', '2026-09-15T00:00:00Z');
" > /dev/null 2>&1

# Jalankan Cron Trigger
CRON_RES=$(app_curl -s -X POST -H "Cookie: ${COOKIE_ADMIN}" "${BASE_URL}/api/cron/run")
echo "Cron run response: ${CRON_RES}"

# Cek apakah rsvp_old_retention terhapus
OLD_EXISTS=$(npx wrangler d1 execute DB --local --command "SELECT count(*) as count FROM rsvps WHERE id = 'rsvp_old_retention';" | grep -o '"count": [0-9]*' | cut -d' ' -f2)
RECENT_EXISTS=$(npx wrangler d1 execute DB --local --command "SELECT count(*) as count FROM rsvps WHERE id = 'rsvp_recent_retention';" | grep -o '"count": [0-9]*' | cut -d' ' -f2)

if [ "${OLD_EXISTS}" != "0" ]; then
  echo "❌ 90-day retention failed: old RSVP was not cleaned up!"
  exit 1
fi
if [ "${RECENT_EXISTS}" != "1" ]; then
  echo "❌ Retention error: recent RSVP was erroneously deleted!"
  exit 1
fi
echo "✅ 90-day retention policy verified: RSVPs expired > 90 days deleted, recent preserved."

echo "=== 6. End-to-End Smoke Test: Registrasi -> Buat -> Publish -> RSVP -> Upgrade ==="
# Reset rate limit registrasi untuk uji otomatis
npx wrangler d1 execute DB --local --command "DELETE FROM rate_limits WHERE key LIKE 'register:ip:%';" > /dev/null 2>&1

E2E_EMAIL="e2e_final_${RANDOM}@example.com"
E2E_NAME="Pasangan E2E"
E2E_PASS="password12345"

# 1. Register
REG_RES=$(app_curl -s -X POST -H "Content-Type: application/json" -d "{\"name\":\"${E2E_NAME}\",\"email\":\"${E2E_EMAIL}\",\"password\":\"${E2E_PASS}\"}" "${BASE_URL}/auth/register")
VERIFY_URL=$(echo "${REG_RES}" | grep -o '"verification_link":"[^"]*' | cut -d'"' -f4)
VERIFY_TOKEN=$(echo "${VERIFY_URL}" | grep -o 'token=[^&]*' | cut -d'=' -f2)

# 2. Verify Email
VERIFY_RES=$(app_curl -s -X GET "${BASE_URL}/auth/verify-email?token=${VERIFY_TOKEN}")
if ! echo "${VERIFY_RES}" | grep -q "Email berhasil diverifikasi"; then
  echo "❌ E2E Email verification failed!"
  exit 1
fi

# 3. Login
LOGIN_HEADERS=$(app_curl -s -i -X POST -H "Content-Type: application/json" -d "{\"email\":\"${E2E_EMAIL}\",\"password\":\"${E2E_PASS}\"}" "${BASE_URL}/auth/login")
SESSION_COOKIE=$(echo "${LOGIN_HEADERS}" | grep -i "set-cookie:" | grep "momently_session=" | head -n1 | cut -d' ' -f2 | tr -d '\r\n;')

# 4. Buat Undangan Draft
E2E_SLUG="e2e-momen-${RANDOM}"
DRAFT_RES=$(app_curl -s -X POST -H "Cookie: ${SESSION_COOKIE}" -H "Content-Type: application/json" -d "{\"title\":\"Pernikahan E2E Final\",\"template_id\":\"tpl_elegan_01\",\"slug\":\"${E2E_SLUG}\"}" "${BASE_URL}/api/invitations")
E2E_INV_ID=$(echo "${DRAFT_RES}" | grep -o '"id":"[^"]*' | cut -d'"' -f4)

# 5. Publish Undangan
PUB_RES=$(app_curl -s -X POST -H "Cookie: ${SESSION_COOKIE}" "${BASE_URL}/api/invitations/${E2E_INV_ID}/publish")
if ! echo "${PUB_RES}" | grep -q "Undangan berhasil dipublikasikan"; then
  echo "❌ E2E Publish failed: ${PUB_RES}"
  exit 1
fi

# 6. Kirim RSVP via Halaman Publik
RSVP_RES=$(curl -s -X POST -H "Host: ${E2E_SLUG}.momently.web.id" -H "X-Forwarded-Host: ${E2E_SLUG}.momently.web.id" -H "Content-Type: application/json" -d '{"guest_name":"Tamu Kehormatan E2E","attendance":"hadir","total_people":2,"message":"Selamat ya!"}' "${BASE_URL}/api/rsvp")
if ! echo "${RSVP_RES}" | grep -q "tersimpan"; then
  echo "❌ E2E Public RSVP submission failed!"
  exit 1
fi

# 7. Upgrade ke Paid
UPGRADE_RES=$(app_curl -s -X POST -H "Cookie: ${SESSION_COOKIE}" "${BASE_URL}/api/invitations/${E2E_INV_ID}/instant-upgrade")
if ! echo "${UPGRADE_RES}" | grep -q "berhasil ditingkatkan ke paket Paid"; then
  echo "❌ E2E Upgrade failed!"
  exit 1
fi

# 8. Export CSV dari Dashboard
CSV_RES=$(app_curl -s -i -H "Cookie: ${SESSION_COOKIE}" "${BASE_URL}/api/invitations/${E2E_INV_ID}/export-csv")
if ! echo "${CSV_RES}" | grep -q "Tamu Kehormatan E2E"; then
  echo "❌ E2E CSV export verification failed!"
  exit 1
fi

echo "✅ Full End-to-End flow passed successfully without any glitches!"

echo ""
echo "🎉 ALL PHASE 10 TESTS PASSED CLEANLY! 🎉"
