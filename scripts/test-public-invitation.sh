#!/usr/bin/env bash
set -e

PORT=8787
BASE_URL="http://localhost:${PORT}"

pub_curl() {
  local host="$1"
  shift
  curl -H "Host: ${host}" -H "X-Forwarded-Host: ${host}" "$@"
}

echo "=== 1. Seed Invitations for Public Page Testing ==="
npx wrangler d1 execute DB --local --command "
INSERT OR IGNORE INTO users (id, name, email, role, created_at)
VALUES ('user_pub_test', 'Pub Tester', 'pubtest@example.com', 'user', '2026-09-30T00:00:00.000Z');

INSERT OR REPLACE INTO invitations (
  id, user_id, template_id, slug, title, event_date, event_time,
  location_name, location_map_url, love_story, music_url, plan, status, created_at
) VALUES
(
  'inv_pub_free', 'user_pub_test', 'tpl_elegan_01', 'budi-ani',
  'Pernikahan Budi & Ani', '2026-12-25', '09:00 WIB',
  'Grand Ballroom Harmoni', 'https://maps.google.com/?q=Harmoni',
  'Kami bertemu di bangku kuliah dan saling berjanji bersama selamanya.',
  NULL, 'free', 'active', '2026-09-30T00:00:00.000Z'
),
(
  'inv_pub_paid', 'user_pub_test', 'tpl_elegan_01', 'roy-linda',
  'Pernikahan Roy & Linda', '2026-11-15', '10:00 WIB',
  'Hotel Mulia Senayan', 'https://maps.google.com/?q=Hotel+Mulia',
  'Cinta kami tumbuh dalam kesederhanaan.',
  'https://cdn.momently.web.id/music/wedding-song.mp3', 'paid', 'active', '2026-09-30T00:00:00.000Z'
);

INSERT OR REPLACE INTO gift_accounts (id, invitation_id, bank_name, account_number, account_holder)
VALUES ('gift_roy', 'inv_pub_paid', 'BCA', '1234567890', 'Roy Suryo');

DELETE FROM rsvps WHERE invitation_id IN ('inv_pub_free', 'inv_pub_paid');
DELETE FROM invitation_views WHERE invitation_id IN ('inv_pub_free', 'inv_pub_paid');
" > /dev/null 2>&1

echo "=== 2. Test XSS Immunity on ?to= Parameter ==="
XSS_PAYLOAD='<script>alert("XSS")</script>'
RES_XSS=$(pub_curl "budi-ani.momently.web.id" -s "${BASE_URL}/?to=${XSS_PAYLOAD}")

# Verifikasi tag script mentah tidak ada di HTML
if echo "$RES_XSS" | grep -q '<script>alert("XSS")</script>'; then
  echo "❌ CRITICAL SECURITY FAIL: Raw <script> tag executed in HTML output!"
  exit 1
else
  echo "✅ XSS Immunity Verified: <script> tag is properly escaped."
fi

if echo "$RES_XSS" | grep -q '&lt;script&gt;'; then
  echo "✅ HTML entities properly escaped (&lt;script&gt;)."
else
  echo "❌ Escaped entities not found in output!"
  exit 1
fi

echo -e "\n=== 3. Test Mobile-First & Meta Tags ==="
if echo "$RES_XSS" | grep -q 'name="viewport" content="width=device-width, initial-scale=1.0"'; then
  echo "✅ Mobile-first viewport tag present."
else
  echo "❌ Missing mobile viewport tag!"
  exit 1
fi

if echo "$RES_XSS" | grep -q 'display=swap'; then
  echo "✅ Google Fonts loaded with font-display: swap."
else
  echo "❌ Fonts missing font-display: swap!"
  exit 1
fi

echo -e "\n=== 4. Test Watermark Rules (Free vs Paid) ==="
# Free plan MUST show watermark
if echo "$RES_XSS" | grep -q 'Dibuat dengan'; then
  echo "✅ Free plan includes Momently watermark."
else
  echo "❌ Free plan missing required watermark!"
  exit 1
fi

# Paid plan MUST NOT show watermark
RES_PAID=$(pub_curl "roy-linda.momently.web.id" -s "${BASE_URL}/")
if echo "$RES_PAID" | grep -q 'class="watermark"'; then
  echo "❌ Paid plan shows watermark! Should be hidden."
  exit 1
else
  echo "✅ Paid plan does not show watermark."
fi

# Paid plan must show gift accounts (amplop digital) and music
if echo "$RES_PAID" | grep -q "Tanda Kasih" && echo "$RES_PAID" | grep -q "1234567890"; then
  echo "✅ Paid plan displays Gift Account (Amplop Digital)."
else
  echo "❌ Paid plan missing gift account!"
  exit 1
fi

if echo "$RES_PAID" | grep -q 'id="bgMusic"'; then
  echo "✅ Paid plan includes background audio player."
else
  echo "❌ Paid plan missing audio player!"
  exit 1
fi

echo -e "\n=== 5. Test RSVP Submission via POST ==="
RSVP_PAYLOAD='{
  "guest_name": "Keluarga Bapak Joko",
  "attendance": "hadir",
  "total_people": 3,
  "message": "Selamat menempuh hidup baru! Semoga samawa selalu. <script>evil()</script>"
}'

RSVP_RES=$(pub_curl "budi-ani.momently.web.id" -s -X POST "${BASE_URL}/rsvp" \
  -H "Content-Type: application/json" \
  -d "$RSVP_PAYLOAD")

echo "RSVP submission response: $RSVP_RES"
if echo "$RSVP_RES" | grep -q "tersimpan"; then
  echo "✅ RSVP submitted successfully."
else
  echo "❌ RSVP submission failed!"
  exit 1
fi

# Cek bahwa RSVP muncul di halaman publik dan pesan ber-XSS di-escape
PAGE_AFTER_RSVP=$(pub_curl "budi-ani.momently.web.id" -s "${BASE_URL}/")
if echo "$PAGE_AFTER_RSVP" | grep -q "Keluarga Bapak Joko"; then
  echo "✅ Submitted RSVP appears on public page."
else
  echo "❌ Submitted RSVP not found on public page!"
  exit 1
fi

if echo "$PAGE_AFTER_RSVP" | grep -q '<script>evil()</script>'; then
  echo "❌ CRITICAL SECURITY FAIL: Unescaped <script> in public RSVP comments!"
  exit 1
else
  echo "✅ Comment XSS immunity verified: script tag in comment is escaped."
fi

echo -e "\n=== 6. Test Free RSVP Limit (Max 20) ==="
# Masukkan 19 RSVP tambahan langsung ke DB agar total mencapai batas 20
npx wrangler d1 execute DB --local --command "
INSERT INTO rsvps (id, invitation_id, guest_name, attendance, total_people, message, is_hidden, created_at)
VALUES
('r1', 'inv_pub_free', 'Tamu 1', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r2', 'inv_pub_free', 'Tamu 2', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r3', 'inv_pub_free', 'Tamu 3', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r4', 'inv_pub_free', 'Tamu 4', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r5', 'inv_pub_free', 'Tamu 5', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r6', 'inv_pub_free', 'Tamu 6', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r7', 'inv_pub_free', 'Tamu 7', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r8', 'inv_pub_free', 'Tamu 8', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r9', 'inv_pub_free', 'Tamu 9', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r10', 'inv_pub_free', 'Tamu 10', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r11', 'inv_pub_free', 'Tamu 11', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r12', 'inv_pub_free', 'Tamu 12', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r13', 'inv_pub_free', 'Tamu 13', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r14', 'inv_pub_free', 'Tamu 14', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r15', 'inv_pub_free', 'Tamu 15', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r16', 'inv_pub_free', 'Tamu 16', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r17', 'inv_pub_free', 'Tamu 17', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r18', 'inv_pub_free', 'Tamu 18', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z'),
('r19', 'inv_pub_free', 'Tamu 19', 'hadir', 1, '', 0, '2026-09-30T00:00:00Z');
" > /dev/null 2>&1

# Kirim RSVP ke-21 (harus ditolak karena free limit maks 20)
RSVP_OVERFLOW=$(pub_curl "budi-ani.momently.web.id" -s -X POST "${BASE_URL}/rsvp" \
  -H "Content-Type: application/json" \
  -d '{"guest_name":"Tamu Ke 21","attendance":"hadir","total_people":1}')

echo "RSVP overflow response: $RSVP_OVERFLOW"
if echo "$RSVP_OVERFLOW" | grep -q "RSVP_LIMIT_REACHED"; then
  echo "✅ Free plan RSVP limit properly enforced (max 20)."
else
  echo "❌ Free plan RSVP limit was not enforced!"
  exit 1
fi

echo -e "\n=== 7. Test Daily Invitation View Counter ==="
VIEW_CHECK=$(npx wrangler d1 execute DB --local --command "SELECT count, view_date FROM invitation_views WHERE invitation_id='inv_pub_free';")
echo "$VIEW_CHECK"
if echo "$VIEW_CHECK" | grep -q '"count"'; then
  echo "✅ Daily invitation view count recorded."
else
  echo "❌ View count not recorded!"
  exit 1
fi

echo -e "\n🎉 ALL PUBLIC INVITATION TESTS PASSED CLEANLY! 🎉"
