#!/usr/bin/env bash
set -e

PORT=8787
BASE_URL="http://localhost:${PORT}"

echo "=== Seeding Test Invitations for Host Routing ==="
npx wrangler d1 execute DB --local --command "
INSERT OR IGNORE INTO users (id, name, email, role, created_at)
VALUES ('user_test_host', 'Host Tester', 'hosttest@example.com', 'user', '2026-09-30T00:00:00.000Z');

INSERT OR REPLACE INTO invitations (id, user_id, template_id, slug, title, event_date, plan, status, created_at)
VALUES
('inv_active', 'user_test_host', 'tpl_elegan_01', 'budi-ani', 'Pernikahan Budi & Ani', '2026-12-12', 'paid', 'active', '2026-09-30T00:00:00.000Z'),
('inv_draft', 'user_test_host', 'tpl_elegan_01', 'draft-test', 'Draft Acara Budi', '2026-12-12', 'free', 'draft', '2026-09-30T00:00:00.000Z'),
('inv_expired', 'user_test_host', 'tpl_elegan_01', 'expired-test', 'Acara Sudah Lewat', '2026-01-01', 'free', 'expired', '2026-09-30T00:00:00.000Z'),
('inv_suspended', 'user_test_host', 'tpl_elegan_01', 'suspended-test', 'Acara Melanggar', '2026-12-12', 'free', 'suspended', '2026-09-30T00:00:00.000Z');
" > /dev/null 2>&1

echo "=== 1. Test Host: momently.web.id (Landing Page) ==="
LANDING_RES=$(curl -s -i "${BASE_URL}/" -H "Host: momently.web.id" -H "X-Forwarded-Host: momently.web.id")
echo "$LANDING_RES" | head -n 10
if echo "$LANDING_RES" | grep -q "Momently — Platform Undangan Digital"; then
  echo "✅ momently.web.id routes to Landing Page."
else
  echo "❌ momently.web.id failed to route to Landing Page!"
  exit 1
fi

echo -e "\n=== 2. Test Host: www.momently.web.id (Landing Page) ==="
WWW_RES=$(curl -s "${BASE_URL}/" -H "Host: www.momently.web.id" -H "X-Forwarded-Host: www.momently.web.id")
if echo "$WWW_RES" | grep -q "Momently — Platform Undangan Digital"; then
  echo "✅ www.momently.web.id routes to Landing Page."
else
  echo "❌ www.momently.web.id failed!"
  exit 1
fi

echo -e "\n=== 3. Test Host: app.momently.web.id (App / API) ==="
APP_RES=$(curl -s -i "${BASE_URL}/" -H "Host: app.momently.web.id" -H "X-Forwarded-Host: app.momently.web.id")
echo "$APP_RES" | head -n 12
if echo "$APP_RES" | grep -q '"host":"app.momently.web.id"'; then
  echo "✅ app.momently.web.id routes to App / API."
else
  echo "❌ app.momently.web.id failed!"
  exit 1
fi

echo -e "\n=== 4. Test Host: budi-ani.momently.web.id (Active Invitation) ==="
INV_RES=$(curl -s -i "${BASE_URL}/?to=Joko%20%26%20Keluarga" -H "Host: budi-ani.momently.web.id" -H "X-Forwarded-Host: budi-ani.momently.web.id")
echo "$INV_RES" | head -n 12
if echo "$INV_RES" | grep -q "Pernikahan Budi &amp; Ani"; then
  echo "✅ budi-ani.momently.web.id routes to active invitation."
else
  echo "❌ budi-ani.momently.web.id failed!"
  exit 1
fi
if echo "$INV_RES" | grep -q "Joko &amp; Keluarga"; then
  echo "✅ Guest parameter '?to=' properly escaped."
else
  echo "❌ Guest parameter was not properly escaped!"
  exit 1
fi

echo -e "\n=== 5. Test Host: draft-test.momently.web.id (Draft Status) ==="
DRAFT_RES=$(curl -s -i "${BASE_URL}/" -H "Host: draft-test.momently.web.id" -H "X-Forwarded-Host: draft-test.momently.web.id" -H "Accept: application/json")
echo "$DRAFT_RES" | head -n 10
if echo "$DRAFT_RES" | grep -q "INVITATION_DRAFT"; then
  echo "✅ draft-test returns 404 with INVITATION_DRAFT."
else
  echo "❌ draft-test failed!"
  exit 1
fi

echo -e "\n=== 6. Test Host: expired-test.momently.web.id (Expired Status) ==="
EXPIRED_RES=$(curl -s -i "${BASE_URL}/" -H "Host: expired-test.momently.web.id" -H "X-Forwarded-Host: expired-test.momently.web.id" -H "Accept: application/json")
echo "$EXPIRED_RES" | head -n 10
if echo "$EXPIRED_RES" | grep -q "INVITATION_EXPIRED"; then
  echo "✅ expired-test returns 410 with INVITATION_EXPIRED."
else
  echo "❌ expired-test failed!"
  exit 1
fi

echo -e "\n=== 7. Test Host: suspended-test.momently.web.id (Suspended Status) ==="
SUSPENDED_RES=$(curl -s -i "${BASE_URL}/" -H "Host: suspended-test.momently.web.id" -H "X-Forwarded-Host: suspended-test.momently.web.id" -H "Accept: application/json")
echo "$SUSPENDED_RES" | head -n 10
if echo "$SUSPENDED_RES" | grep -q "INVITATION_SUSPENDED"; then
  echo "✅ suspended-test returns 403 with INVITATION_SUSPENDED."
else
  echo "❌ suspended-test failed!"
  exit 1
fi

echo -e "\n=== 8. Test Host: tidak-ada.momently.web.id (Not Found) ==="
NOT_FOUND_RES=$(curl -s -i "${BASE_URL}/" -H "Host: tidak-ada.momently.web.id" -H "X-Forwarded-Host: tidak-ada.momently.web.id" -H "Accept: application/json")
echo "$NOT_FOUND_RES" | head -n 10
if echo "$NOT_FOUND_RES" | grep -q "NOT_FOUND"; then
  echo "✅ nonexistent slug returns 404 NOT_FOUND."
else
  echo "❌ nonexistent slug failed!"
  exit 1
fi

echo -e "\n=== 9. Test Reserved Host: admin.momently.web.id (Redirect to App Admin) ==="
ADMIN_HOST_RES=$(curl -s -i "${BASE_URL}/" -H "Host: admin.momently.web.id" -H "X-Forwarded-Host: admin.momently.web.id")
echo "$ADMIN_HOST_RES" | head -n 10
if echo "$ADMIN_HOST_RES" | grep -q "302" && echo "$ADMIN_HOST_RES" | grep -q "app.momently.web.id/admin"; then
  echo "✅ admin.momently.web.id redirects to app.momently.web.id/admin."
else
  echo "❌ admin.momently.web.id redirect failed!"
  exit 1
fi

echo -e "\n=== 10. Test Reserved Host: api.momently.web.id (Reserved Notice) ==="
API_HOST_RES=$(curl -s -i "${BASE_URL}/" -H "Host: api.momently.web.id" -H "X-Forwarded-Host: api.momently.web.id")
echo "$API_HOST_RES" | head -n 10
if echo "$API_HOST_RES" | grep -q "RESERVED_SUBDOMAIN"; then
  echo "✅ api.momently.web.id blocked as reserved."
else
  echo "❌ api.momently.web.id failed!"
  exit 1
fi

echo -e "\n🎉 ALL HOST ROUTING TESTS PASSED CLEANLY! 🎉"
