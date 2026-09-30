#!/usr/bin/env bash
set -e

PORT=8787
BASE_URL="http://localhost:${PORT}"
COOKIE_JAR="/tmp/auth-cookies.txt"
rm -f "$COOKIE_JAR"

# Helper curl yang selalu mengarah ke app.momently.web.id
app_curl() {
  curl -H "Host: app.momently.web.id" -H "X-Forwarded-Host: app.momently.web.id" "$@"
}

# Reset user test data in local D1
npx wrangler d1 execute DB --local --command "DELETE FROM email_verifications; DELETE FROM sessions; DELETE FROM users WHERE email IN ('budi@example.com', 'andykevonata@gmail.com', 'spammer@mailinator.com'); DELETE FROM rate_limits;" > /dev/null 2>&1

echo "=== 1. Test Disposable Email Rejection ==="
RES=$(app_curl -s -X POST "${BASE_URL}/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"name":"Spammer","email":"spammer@mailinator.com","password":"Password123!"}')
echo "$RES"
if echo "$RES" | grep -q "disposable"; then
  echo "✅ Disposable email properly blocked."
else
  echo "❌ Disposable email was not blocked!"
  exit 1
fi

echo -e "\n=== 2. Test Register Regular User ==="
RES=$(app_curl -s -X POST "${BASE_URL}/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"name":"Budi Santoso","email":"budi@example.com","password":"Password123!"}')
echo "$RES"
if echo "$RES" | grep -q "Pendaftaran berhasil"; then
  echo "✅ Regular user registration successful."
else
  echo "❌ Regular user registration failed!"
  exit 1
fi

echo -e "\n=== 3. Test Email Verification Token ==="
TOKEN=$(echo "$RES" | grep -o 'token=[a-f0-9]*' | head -n 1 | cut -d'=' -f2)
echo "Extracted Verification Token: $TOKEN"

VERIFY_RES=$(app_curl -s "${BASE_URL}/auth/verify-email?token=${TOKEN}")
echo "Verify response: $VERIFY_RES"
if echo "$VERIFY_RES" | grep -q "Email berhasil diverifikasi"; then
  echo "✅ Email verification endpoint passed."
else
  echo "❌ Email verification failed!"
  exit 1
fi

echo -e "\n=== 4. Test Login Regular User ==="
LOGIN_RES=$(app_curl -s -i -X POST "${BASE_URL}/auth/login" \
  -c "$COOKIE_JAR" \
  -H "Content-Type: application/json" \
  -d '{"email":"budi@example.com","password":"Password123!"}')
echo "$LOGIN_RES"
if echo "$LOGIN_RES" | grep -q "Login berhasil"; then
  echo "✅ Regular user login passed."
else
  echo "❌ Regular user login failed!"
  exit 1
fi

echo -e "\n=== 5. Check Host-Only Cookie Header ==="
SET_COOKIE=$(echo "$LOGIN_RES" | grep -i "set-cookie")
echo "Set-Cookie header: $SET_COOKIE"
if echo "$SET_COOKIE" | grep -iq "Domain="; then
  echo "❌ Cookie contains Domain attribute! Should be host-only."
  exit 1
else
  echo "✅ Cookie is host-only (no Domain attribute). Will not leak to {slug}.momently.web.id!"
fi

echo -e "\n=== 6. Test Protected Endpoint /api/verified-only ==="
VERIFIED_TEST=$(app_curl -s -b "$COOKIE_JAR" "${BASE_URL}/api/verified-only")
echo "$VERIFIED_TEST"
if echo "$VERIFIED_TEST" | grep -q "Akses user terverifikasi berhasil"; then
  echo "✅ /api/verified-only accessible by verified user."
else
  echo "❌ /api/verified-only access failed!"
  exit 1
fi

echo -e "\n=== 7. Test Admin Protection: Regular User cannot access /api/admin-only ==="
ADMIN_DENIED=$(app_curl -s -b "$COOKIE_JAR" "${BASE_URL}/api/admin-only")
echo "$ADMIN_DENIED"
if echo "$ADMIN_DENIED" | grep -q "FORBIDDEN"; then
  echo "✅ Regular user properly denied access to /api/admin-only (403 FORBIDDEN)."
else
  echo "❌ Regular user was not denied from admin endpoint!"
  exit 1
fi

echo -e "\n=== 8. Test Admin Bootstrap (andykevonata@gmail.com in ADMIN_EMAILS) ==="
ADMIN_REG=$(app_curl -s -X POST "${BASE_URL}/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"name":"Andy Kevonata","email":"andykevonata@gmail.com","password":"AdminPassword123!"}')
echo "$ADMIN_REG"
ADMIN_TOKEN=$(echo "$ADMIN_REG" | grep -o 'token=[a-f0-9]*' | head -n 1 | cut -d'=' -f2)
echo "Extracted Admin Token: $ADMIN_TOKEN"

ADMIN_VERIFY_RES=$(app_curl -s "${BASE_URL}/auth/verify-email?token=${ADMIN_TOKEN}")
echo "Admin verify response: $ADMIN_VERIFY_RES"

if echo "$ADMIN_VERIFY_RES" | grep -q '"role":"admin"'; then
  echo "✅ Admin bootstrap verified: role automatically set to 'admin'!"
else
  echo "❌ Admin bootstrap failed: role is not 'admin'!"
  exit 1
fi

echo -e "\n=== 9. Test Login as Admin and Access /api/admin-only ==="
rm -f "$COOKIE_JAR"
ADMIN_LOGIN_RES=$(app_curl -s -i -X POST "${BASE_URL}/auth/login" \
  -c "$COOKIE_JAR" \
  -H "Content-Type: application/json" \
  -d '{"email":"andykevonata@gmail.com","password":"AdminPassword123!"}')
echo "$ADMIN_LOGIN_RES"

ADMIN_ACCESS=$(app_curl -s -b "$COOKIE_JAR" "${BASE_URL}/api/admin-only")
echo "$ADMIN_ACCESS"
if echo "$ADMIN_ACCESS" | grep -q "Akses admin berhasil"; then
  echo "✅ Admin user successfully accessed /api/admin-only!"
else
  echo "❌ Admin user access to /api/admin-only failed!"
  exit 1
fi

echo -e "\n=== 10. Test Logout ==="
LOGOUT_RES=$(app_curl -s -i -X POST "${BASE_URL}/auth/logout" -b "$COOKIE_JAR" -c "$COOKIE_JAR")
echo "$LOGOUT_RES"

# After logout, accessing /api/user-only should fail (401)
LOGOUT_TEST=$(app_curl -s "${BASE_URL}/api/user-only" -b "$COOKIE_JAR")
echo "After logout response: $LOGOUT_TEST"
if echo "$LOGOUT_TEST" | grep -q "Autentikasi dibutuhkan"; then
  echo "✅ Logout successfully destroyed session and cleared cookie."
else
  echo "❌ Session still valid after logout!"
  exit 1
fi

echo -e "\n🎉 ALL AUTH TESTS PASSED CLEANLY! 🎉"
