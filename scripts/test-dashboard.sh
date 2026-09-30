#!/usr/bin/env bash
set -e

PORT=8787
BASE_URL="http://localhost:${PORT}"
COOKIE_JAR="/tmp/dash-cookies.txt"
rm -f "$COOKIE_JAR"

app_curl() {
  curl -H "Host: app.momently.web.id" -H "X-Forwarded-Host: app.momently.web.id" "$@"
}

echo "=== 1. Setup User for Dashboard Testing ==="
npx wrangler d1 execute DB --local --command "
DELETE FROM email_verifications WHERE user_id IN (SELECT id FROM users WHERE email='user_dash@example.com');
DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email='user_dash@example.com');
DELETE FROM gallery_photos WHERE invitation_id IN (SELECT id FROM invitations WHERE user_id IN (SELECT id FROM users WHERE email='user_dash@example.com'));
DELETE FROM guests WHERE invitation_id IN (SELECT id FROM invitations WHERE user_id IN (SELECT id FROM users WHERE email='user_dash@example.com'));
DELETE FROM invitations WHERE user_id IN (SELECT id FROM users WHERE email='user_dash@example.com');
DELETE FROM users WHERE email='user_dash@example.com';
" > /dev/null 2>&1

REG_RES=$(app_curl -s -X POST "${BASE_URL}/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"name":"User Dashboard","email":"user_dash@example.com","password":"Password123!"}')

VERIFY_TOKEN=$(echo "$REG_RES" | grep -o 'token=[a-f0-9]*' | head -n 1 | cut -d'=' -f2)
app_curl -s "${BASE_URL}/auth/verify-email?token=${VERIFY_TOKEN}" > /dev/null

LOGIN_RES=$(app_curl -s -X POST "${BASE_URL}/auth/login" \
  -c "$COOKIE_JAR" \
  -H "Content-Type: application/json" \
  -d '{"email":"user_dash@example.com","password":"Password123!"}')

if echo "$LOGIN_RES" | grep -q "Login berhasil"; then
  echo "✅ User logged in successfully."
else
  echo "❌ Login failed!"
  exit 1
fi

echo -e "\n=== 2. Test Check Slug Real-Time ==="
SLUG_VALID=$(app_curl -s -b "$COOKIE_JAR" "${BASE_URL}/api/invitations/check-slug?slug=rian-maya")
echo "Valid slug check: $SLUG_VALID"
if echo "$SLUG_VALID" | grep -q '"available":true'; then
  echo "✅ Valid slug available."
else
  echo "❌ Valid slug rejected!"
  exit 1
fi

SLUG_RESERVED=$(app_curl -s -b "$COOKIE_JAR" "${BASE_URL}/api/invitations/check-slug?slug=admin")
echo "Reserved slug check: $SLUG_RESERVED"
if echo "$SLUG_RESERVED" | grep -q '"available":false'; then
  echo "✅ Reserved slug properly blocked."
else
  echo "❌ Reserved slug not blocked!"
  exit 1
fi

SLUG_BANNED=$(app_curl -s -b "$COOKIE_JAR" "${BASE_URL}/api/invitations/check-slug?slug=judi-slot-online")
echo "Banned word slug check: $SLUG_BANNED"
if echo "$SLUG_BANNED" | grep -q '"available":false'; then
  echo "✅ Banned word slug properly blocked."
else
  echo "❌ Banned word slug not blocked!"
  exit 1
fi

echo -e "\n=== 3. Test Create Invitation Draft ==="
CREATE_RES=$(app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations" \
  -H "Content-Type: application/json" \
  -d '{
    "template_id": "tpl_elegan_01",
    "title": "Pernikahan Rian & Maya",
    "slug": "rian-maya",
    "event_date": "2026-11-20",
    "event_time": "10:00 WIB",
    "location_name": "Gedung Pernikahan Harmoni",
    "love_story": "Pertemuan pertama di universitas tahun 2020."
  }')
echo "$CREATE_RES"
INV_ID=$(echo "$CREATE_RES" | grep -o '"id":"[^"]*' | head -n 1 | cut -d'"' -f4)
echo "Created Invitation ID: $INV_ID"

if echo "$CREATE_RES" | grep -q '"status":"draft"'; then
  echo "✅ Invitation draft created successfully."
else
  echo "❌ Failed to create draft!"
  exit 1
fi

echo -e "\n=== 4. Test Draft Limit (Max 5 Drafts) ==="
# Buat draft 2, 3, 4, 5
D2_RES=$(app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations" -H "Content-Type: application/json" -d '{"template_id":"tpl_elegan_01","title":"Draft 2","slug":"draft-dua"}')
DRAFT_2_ID=$(echo "$D2_RES" | grep -o '"id":"[^"]*' | head -n 1 | cut -d'"' -f4)
echo "Draft 2 ID: $DRAFT_2_ID"

app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations" -H "Content-Type: application/json" -d '{"template_id":"tpl_elegan_01","title":"Draft 3","slug":"draft-tiga"}' > /dev/null
app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations" -H "Content-Type: application/json" -d '{"template_id":"tpl_elegan_01","title":"Draft 4","slug":"draft-empat"}' > /dev/null
app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations" -H "Content-Type: application/json" -d '{"template_id":"tpl_elegan_01","title":"Draft 5","slug":"draft-lima"}' > /dev/null

# Coba buat draft ke-6 (seharusnya ditolak)
DRAFT_6_RES=$(app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations" \
  -H "Content-Type: application/json" \
  -d '{"template_id":"tpl_elegan_01","title":"Draft 6 Melebihi Batas","slug":"draft-enam"}')
echo "Draft 6 creation response: $DRAFT_6_RES"
if echo "$DRAFT_6_RES" | grep -q "DRAFT_LIMIT_REACHED"; then
  echo "✅ Draft limit properly enforced (max 5)."
else
  echo "❌ Draft limit was not enforced!"
  exit 1
fi

echo -e "\n=== 5. Test Photo Upload to R2 Bucket (Free max 3) ==="
# Buat file gambar dummy untuk testing
TMP_IMG="/tmp/test_photo.jpg"
echo "dummy image content" > "$TMP_IMG"

UPLOAD_1=$(app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations/${INV_ID}/photos" \
  -F "photo=@${TMP_IMG};type=image/jpeg")
echo "Photo 1 Upload: $UPLOAD_1"
if echo "$UPLOAD_1" | grep -q '"success":true'; then
  echo "✅ Photo 1 uploaded to R2 successfully."
else
  echo "❌ Photo 1 upload failed!"
  exit 1
fi

# Upload foto 2 dan 3
app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations/${INV_ID}/photos" -F "photo=@${TMP_IMG};type=image/jpeg" > /dev/null
app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations/${INV_ID}/photos" -F "photo=@${TMP_IMG};type=image/jpeg" > /dev/null

# Coba upload foto ke-4 (harus ditolak untuk paket Free)
UPLOAD_4=$(app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations/${INV_ID}/photos" \
  -F "photo=@${TMP_IMG};type=image/jpeg")
echo "Photo 4 Upload (exceed limit): $UPLOAD_4"
if echo "$UPLOAD_4" | grep -q "PHOTO_LIMIT_EXCEEDED"; then
  echo "✅ Photo limit (3 for free) enforced."
else
  echo "❌ Photo limit was not enforced!"
  exit 1
fi
rm -f "$TMP_IMG"

echo -e "\n=== 6. Test Music Feature Locking for Free Plan ==="
TMP_AUDIO="/tmp/test_audio.mp3"
echo "dummy audio" > "$TMP_AUDIO"
MUSIC_RES=$(app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations/${INV_ID}/music" \
  -F "music=@${TMP_AUDIO};type=audio/mpeg")
echo "Music upload response: $MUSIC_RES"
if echo "$MUSIC_RES" | grep -q "FEATURE_LOCKED"; then
  echo "✅ Music feature properly locked for free plan."
else
  echo "❌ Music feature was not locked!"
  exit 1
fi
rm -f "$TMP_AUDIO"

echo -e "\n=== 7. Test Guest Management & Link Generator ==="
GUEST_RES=$(app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations/${INV_ID}/guests" \
  -H "Content-Type: application/json" \
  -d '{"guest_name":"Bapak Hendra & Rekan"}')
echo "$GUEST_RES"
if echo "$GUEST_RES" | grep -q "invitation_link"; then
  echo "✅ Guest created with personalized invitation link."
else
  echo "❌ Guest creation failed!"
  exit 1
fi

echo -e "\n=== 8. Test Preview Endpoint (Identik Publik) ==="
PREVIEW_RES=$(app_curl -s -b "$COOKIE_JAR" "${BASE_URL}/dashboard/invitations/${INV_ID}/preview?to=Bapak%20Hendra")
if echo "$PREVIEW_RES" | grep -q "Pernikahan Rian &amp; Maya" && echo "$PREVIEW_RES" | grep -q "Mode Preview Draft"; then
  echo "✅ Preview renders identical public view with preview header."
else
  echo "❌ Preview rendering failed!"
  exit 1
fi

# Cek bahwa halaman publik masih 404 (karena masih draft)
PUB_RES=$(curl -s -i "${BASE_URL}/" -H "Host: rian-maya.momently.web.id" -H "X-Forwarded-Host: rian-maya.momently.web.id")
if echo "$PUB_RES" | grep -q "Undangan Belum Dipublikasikan"; then
  echo "✅ Public access blocked while still in draft."
else
  echo "❌ Public access was not blocked!"
  exit 1
fi

echo -e "\n=== 9. Test Publish & Free Limit ==="
PUB_ACTION=$(app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations/${INV_ID}/publish")
echo "Publish response: $PUB_ACTION"
if echo "$PUB_ACTION" | grep -q '"status":"active"'; then
  echo "✅ Invitation published successfully."
else
  echo "❌ Publish failed!"
  exit 1
fi

# Cek halaman publik sekarang sudah 200 OK
PUB_ACTIVE=$(curl -s -i "${BASE_URL}/?to=Bapak%20Hendra" -H "Host: rian-maya.momently.web.id" -H "X-Forwarded-Host: rian-maya.momently.web.id")
if echo "$PUB_ACTIVE" | grep -q "Pernikahan Rian &amp; Maya"; then
  echo "✅ Public invitation is now live (200 OK)."
else
  echo "❌ Live public invitation failed!"
  exit 1
fi

# Coba publish undangan free kedua (harus ditolak: maks 1 free aktif)
PUB_2_RES=$(app_curl -s -b "$COOKIE_JAR" -X POST "${BASE_URL}/api/invitations/${DRAFT_2_ID}/publish")
echo "Publish second free response: $PUB_2_RES"
if echo "$PUB_2_RES" | grep -q "FREE_PUBLISH_LIMIT"; then
  echo "✅ Free publish limit enforced (max 1 active free invitation)."
else
  echo "❌ Free publish limit was not enforced!"
  exit 1
fi

echo -e "\n=== 10. Test Slug Change Rules After Publish ==="
# Ganti slug ke-1 setelah publish (diizinkan)
SLUG_CHG_1=$(app_curl -s -b "$COOKIE_JAR" -X PUT "${BASE_URL}/api/invitations/${INV_ID}" \
  -H "Content-Type: application/json" \
  -d '{"slug":"rian-maya-wedding"}')
echo "Slug change 1: $SLUG_CHG_1"
if echo "$SLUG_CHG_1" | grep -q '"slug_changed_count":1'; then
  echo "✅ First slug change after publish allowed."
else
  echo "❌ First slug change failed!"
  exit 1
fi

# Ganti slug ke-2 setelah publish (harus ditolak: maks 1x)
SLUG_CHG_2=$(app_curl -s -b "$COOKIE_JAR" -X PUT "${BASE_URL}/api/invitations/${INV_ID}" \
  -H "Content-Type: application/json" \
  -d '{"slug":"rian-maya-final"}')
echo "Slug change 2 (exceed limit): $SLUG_CHG_2"
if echo "$SLUG_CHG_2" | grep -q "SLUG_CHANGE_LIMIT_REACHED"; then
  echo "✅ Slug change limit after publish enforced (max 1x)."
else
  echo "❌ Slug change limit was not enforced!"
  exit 1
fi

echo -e "\n=== 11. Test Soft Delete ==="
DEL_RES=$(app_curl -s -b "$COOKIE_JAR" -X DELETE "${BASE_URL}/api/invitations/${INV_ID}")
echo "Delete response: $DEL_RES"
if echo "$DEL_RES" | grep -q "Undangan berhasil dihapus"; then
  echo "✅ Invitation soft deleted."
else
  echo "❌ Soft delete failed!"
  exit 1
fi

# Cek tidak lagi muncul di list undangan
LIST_RES=$(app_curl -s -b "$COOKIE_JAR" "${BASE_URL}/api/invitations")
if echo "$LIST_RES" | grep -q "rian-maya-wedding"; then
  echo "❌ Deleted invitation still appearing in list!"
  exit 1
else
  echo "✅ Deleted invitation excluded from active list."
fi

echo -e "\n=== 12. Test Dashboard UI View (/dashboard) ==="
DASH_UI=$(app_curl -s -b "$COOKIE_JAR" "${BASE_URL}/dashboard")
if echo "$DASH_UI" | grep -q "Dashboard Undangan" && echo "$DASH_UI" | grep -q "User Dashboard"; then
  echo "✅ Dashboard HTML UI rendered successfully."
else
  echo "❌ Dashboard UI rendering failed!"
  exit 1
fi

echo -e "\n🎉 ALL DASHBOARD TESTS PASSED CLEANLY! 🎉"
