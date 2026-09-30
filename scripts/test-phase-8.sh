#!/usr/bin/env bash
set -e

BASE_URL="http://localhost:8787"
APP_HOST="app.momently.web.id"

app_curl() {
  curl -H "Host: ${APP_HOST}" -H "X-Forwarded-Host: ${APP_HOST}" "$@"
}

echo "=== 1. Setup Admin & Regular User Sessions ==="
npx wrangler d1 execute DB --local --command "
DELETE FROM users WHERE email IN ('admin_p8@momently.web.id', 'user_p8@example.com');
DELETE FROM invitations WHERE id = 'inv_p8_mod';
DELETE FROM templates WHERE id LIKE 'tpl_test_p8%';

INSERT INTO users (id, name, email, password_hash, role, email_verified_at, created_at)
VALUES 
('admin_p8', 'Admin P8', 'admin_p8@momently.web.id', '\$argon2id\$dummy', 'admin', '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z'),
('user_p8', 'User P8', 'user_p8@example.com', '\$argon2id\$dummy', 'user', '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z');

-- Hashed session tokens
INSERT INTO sessions (id, user_id, expires_at, created_at)
VALUES 
('cdbe06ea442b0a926fa097657da387a93f624d2c4e3dda0d50cb04c8026a5b0f', 'admin_p8', '2026-10-30T00:00:00Z', '2026-09-30T00:00:00Z'),
('40a39a6f0b066ae8323861fb655c269bb32fbec299d096c23a530de680de230c', 'user_p8', '2026-10-30T00:00:00Z', '2026-09-30T00:00:00Z');

INSERT INTO invitations (
  id, user_id, template_id, slug, title, event_date, plan, status, created_at
) VALUES (
  'inv_p8_mod', 'user_p8', 'tpl_elegan_01', 'p8-moderasi',
  'Acara P8 Moderasi', '2026-12-12', 'free', 'active', '2026-09-30T00:00:00Z'
);
" > /dev/null 2>&1

ADMIN_COOKIE="momently_session=token_admin_p8"
USER_COOKIE="momently_session=token_user_p8"

echo "=== 2. Admin Guard: Regular User Denied, Admin Granted ==="
REG_RES=$(app_curl -s -i -H "Cookie: ${USER_COOKIE}" "${BASE_URL}/admin")
if ! echo "${REG_RES}" | grep -q "403 Forbidden"; then
  echo "❌ Expected 403 Forbidden for regular user on /admin, got: ${REG_RES}"
  exit 1
fi
echo "✅ Regular user denied access to /admin (403 Forbidden)."

ADMIN_HTML=$(app_curl -s -H "Cookie: ${ADMIN_COOKIE}" "${BASE_URL}/admin")
if ! echo "${ADMIN_HTML}" | grep -q "Admin & CMS Panel — Momently"; then
  echo "❌ Admin panel HTML failed to render!"
  exit 1
fi
echo "✅ Admin panel accessed successfully (200 OK)."

echo "=== 3. CRUD Template: Buat Template Baru dari CMS ==="
CREATE_TPL_PAYLOAD='{
  "name": "Botanical Garden P8",
  "description": "Desain hijau alami dedaunan dan bunga tropis",
  "event_type": "nikah",
  "base_layout": "single_page_scroll",
  "sort_order": 10,
  "is_premium": 0,
  "is_active": 1,
  "config_json": "{\"theme\":\"botanical\",\"palette\":{\"primary\":\"#2d4a22\",\"secondary\":\"#5c7350\",\"background\":\"#f4f7f2\",\"surface\":\"#ffffff\",\"text\":\"#1a2417\",\"muted\":\"#6e7f67\",\"accent\":\"#8ea87d\"},\"fonts\":{\"heading\":\"Playfair Display, serif\",\"body\":\"Plus Jakarta Sans, sans-serif\"},\"sections\":[{\"id\":\"cover\",\"enabled\":true,\"title\":\"Buka Undangan\"}],\"animation\":\"fade-up\"}"
}'

CREATE_RES=$(app_curl -s -X POST -H "Cookie: ${ADMIN_COOKIE}" -H "Content-Type: application/json" -d "${CREATE_TPL_PAYLOAD}" "${BASE_URL}/admin/api/templates")
echo "Create template response: ${CREATE_RES}"

TPL_ID=$(echo "${CREATE_RES}" | grep -o '"id":"[^"]*' | cut -d'"' -f4)
if [ -z "${TPL_ID}" ]; then
  echo "❌ Failed to create new template!"
  exit 1
fi
echo "✅ New template created from CMS: ID=${TPL_ID}"

echo "=== 4. Update Template: Naikkan Versi Otomatis ==="
UPDATE_TPL_PAYLOAD='{
  "name": "Botanical Garden P8 (Updated)",
  "config_json": "{\"theme\":\"botanical\",\"animation\":\"zoom-in\"}"
}'
UPDATE_RES=$(app_curl -s -X PUT -H "Cookie: ${ADMIN_COOKIE}" -H "Content-Type: application/json" -d "${UPDATE_TPL_PAYLOAD}" "${BASE_URL}/admin/api/templates/${TPL_ID}")
echo "Update template response: ${UPDATE_RES}"

if ! echo "${UPDATE_RES}" | grep -q '"version":2'; then
  echo "❌ Expected version 2 after update!"
  exit 1
fi
echo "✅ Template updated successfully and version incremented to v2."

echo "=== 5. Duplikat Template ==="
DUP_RES=$(app_curl -s -X POST -H "Cookie: ${ADMIN_COOKIE}" "${BASE_URL}/admin/api/templates/${TPL_ID}/duplicate")
echo "Duplicate response: ${DUP_RES}"
DUP_ID=$(echo "${DUP_RES}" | grep -o '"id":"[^"]*' | cut -d'"' -f4)
if [ -z "${DUP_ID}" ]; then
  echo "❌ Template duplication failed!"
  exit 1
fi
echo "✅ Template duplicated: DUP_ID=${DUP_ID}"

echo "=== 6. Upload Aset / Thumbnail ke R2 (templates/{id}/...) ==="
echo "fake_png_image_data_for_r2" > /tmp/test_thumb.png
ASSET_RES=$(app_curl -s -X POST -H "Cookie: ${ADMIN_COOKIE}" -F "file=@/tmp/test_thumb.png;type=image/png" "${BASE_URL}/admin/api/templates/${TPL_ID}/assets")
echo "Asset upload response: ${ASSET_RES}"
if ! echo "${ASSET_RES}" | grep -q "templates/${TPL_ID}/"; then
  echo "❌ R2 asset upload failed!"
  exit 1
fi
echo "✅ Asset uploaded to R2 under templates/${TPL_ID}/."

echo "=== 7. Hapus Template: Proteksi Template yang Sudah Dipakai ==="
# Buat undangan yang memakai TPL_ID
npx wrangler d1 execute DB --local --command "
INSERT INTO invitations (id, user_id, template_id, slug, title, event_date, plan, status, created_at)
VALUES ('inv_p8_used', 'user_p8', '${TPL_ID}', 'p8-botanical', 'Acara Botanical', '2026-11-11', 'free', 'draft', '2026-09-30T00:00:00Z');
" > /dev/null 2>&1

DEL_USED_RES=$(app_curl -s -X DELETE -H "Cookie: ${ADMIN_COOKIE}" "${BASE_URL}/admin/api/templates/${TPL_ID}")
echo "Delete used template response: ${DEL_USED_RES}"
if ! echo "${DEL_USED_RES}" | grep -q "is_active = 0"; then
  echo "❌ Used template was not protected by deactivation!"
  exit 1
fi
echo "✅ In-use template safely deactivated (is_active=0) without breaking database constraints."

# Hapus template duplikat yang belum dipakai (harus terhapus permanen)
DEL_UNUSED_RES=$(app_curl -s -X DELETE -H "Cookie: ${ADMIN_COOKIE}" "${BASE_URL}/admin/api/templates/${DUP_ID}")
if ! echo "${DEL_UNUSED_RES}" | grep -q "berhasil dihapus permanen"; then
  echo "❌ Unused template deletion failed!"
  exit 1
fi
echo "✅ Unused template deleted permanently."

echo "=== 8. Moderasi Undangan: Suspend & Aktifkan ==="
SUSPEND_RES=$(app_curl -s -X POST -H "Cookie: ${ADMIN_COOKIE}" -H "Content-Type: application/json" -d '{"status":"suspended"}' "${BASE_URL}/admin/api/invitations/inv_p8_mod/status")
echo "Suspend response: ${SUSPEND_RES}"

# Verifikasi akses publik undangan yang disuspend
PUB_RES=$(curl -s -i -H "Host: p8-moderasi.momently.web.id" -H "X-Forwarded-Host: p8-moderasi.momently.web.id" "${BASE_URL}/")
if ! echo "${PUB_RES}" | grep -q "403 Forbidden"; then
  echo "❌ Suspended invitation did not return 403 Forbidden on public page!"
  exit 1
fi
echo "✅ Suspended invitation returns 403 Forbidden on public URL."

# Aktifkan kembali
UNSUSPEND_RES=$(app_curl -s -X POST -H "Cookie: ${ADMIN_COOKIE}" -H "Content-Type: application/json" -d '{"status":"active"}' "${BASE_URL}/admin/api/invitations/inv_p8_mod/status")
PUB_RES_2=$(curl -s -i -H "Host: p8-moderasi.momently.web.id" -H "X-Forwarded-Host: p8-moderasi.momently.web.id" "${BASE_URL}/")
if ! echo "${PUB_RES_2}" | grep -q "200 OK"; then
  echo "❌ Unsuspended invitation did not return 200 OK!"
  exit 1
fi
echo "✅ Unsuspended invitation restored and accessible again (200 OK)."

echo "=== 9. Platform Settings Update (Pricing & Limits) ==="
SETTINGS_RES=$(app_curl -s -X POST -H "Cookie: ${ADMIN_COOKIE}" -H "Content-Type: application/json" -d '{
  "pricing": "{\"upgrade_price\":120000,\"currency\":\"IDR\"}"
}' "${BASE_URL}/admin/api/settings")
echo "Settings update response: ${SETTINGS_RES}"
if ! echo "${SETTINGS_RES}" | grep -q "berhasil disimpan"; then
  echo "❌ Settings update failed!"
  exit 1
fi
echo "✅ Platform settings updated successfully."

echo "=== 10. Verifikasi Definition of Done: Template Baru Dipilih oleh Undangan ==="
# Aktifkan kembali template TPL_ID
app_curl -s -X PUT -H "Cookie: ${ADMIN_COOKIE}" -H "Content-Type: application/json" -d '{"is_active": 1}' "${BASE_URL}/admin/api/templates/${TPL_ID}" > /dev/null

# Template baru yang dibuat dari CMS dapat langsung dipilih oleh user di dashboard
NEW_INV_RES=$(app_curl -s -X POST -H "Cookie: ${USER_COOKIE}" -H "Content-Type: application/json" -d "{
  \"title\": \"Pernikahan Botanical Baru\",
  \"template_id\": \"${TPL_ID}\",
  \"slug\": \"botanical-baru-test\"
}" "${BASE_URL}/api/invitations")
echo "New invitation with CMS template: ${NEW_INV_RES}"
if ! echo "${NEW_INV_RES}" | grep -q '"success":true'; then
  echo "❌ Failed to create invitation using new CMS template!"
  exit 1
fi
echo "✅ New invitation created using CMS template without redeploying code!"

echo ""
echo "🎉 ALL PHASE 8 TESTS PASSED CLEANLY! 🎉"
