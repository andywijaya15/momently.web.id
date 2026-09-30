#!/usr/bin/env bash
set -e

BASE_URL="http://localhost:8787"
APP_HOST="app.momently.web.id"

app_curl() {
  curl -H "Host: ${APP_HOST}" -H "X-Forwarded-Host: ${APP_HOST}" "$@"
}

echo "=== 1. Setup Test User & Free Invitation for Payment Testing ==="
npx wrangler d1 execute DB --local --command "
DELETE FROM users WHERE email = 'p7_user@example.com';
DELETE FROM invitations WHERE id = 'inv_p7_pay';
DELETE FROM transactions WHERE user_id = 'user_p7';

INSERT INTO users (id, name, email, password_hash, role, email_verified_at, created_at)
VALUES (
  'user_p7', 'User Pembayaran', 'p7_user@example.com',
  '\$argon2id\$v=19\$m=65536,t=3,p=4\$dummyhash', 'user', '2026-09-30T00:00:00Z', '2026-09-30T00:00:00Z'
);

-- Hashed session token for 'token_p7_session'
INSERT INTO sessions (id, user_id, expires_at, created_at)
VALUES (
  'ae24dae0a51a90956d80f3b28de9f1d548e7b963f3e3cbbf6ece5d939a5b417b',
  'user_p7', '2026-10-30T00:00:00Z', '2026-09-30T00:00:00Z'
);

INSERT INTO invitations (
  id, user_id, template_id, slug, title, event_date, plan, status, expires_at, created_at
) VALUES (
  'inv_p7_pay', 'user_p7', 'tpl_elegan_01', 'p7-wedding',
  'Pernikahan P7', '2026-10-25', 'free', 'active', '2026-10-14T00:00:00Z', '2026-09-30T00:00:00Z'
);
" > /dev/null 2>&1

AUTH_COOKIE="momently_session=token_p7_session"

echo "=== 2. Test Inisiasi Transaksi Upgrade (POST /api/invitations/:id/upgrade) ==="
UPGRADE_RES=$(app_curl -s -X POST -H "Cookie: ${AUTH_COOKIE}" "${BASE_URL}/api/invitations/inv_p7_pay/upgrade")
echo "Upgrade response: ${UPGRADE_RES}"

TX_ID=$(echo "${UPGRADE_RES}" | grep -o '"transaction_id":"[^"]*' | cut -d'"' -f4)
SNAP_TOKEN=$(echo "${UPGRADE_RES}" | grep -o '"token":"[^"]*' | cut -d'"' -f4)

if [ -z "${TX_ID}" ] || [ -z "${SNAP_TOKEN}" ]; then
  echo "❌ Failed to create upgrade transaction!"
  exit 1
fi
echo "✅ Upgrade transaction initiated: TX_ID=${TX_ID}, SNAP_TOKEN=${SNAP_TOKEN}"

# Verifikasi status transaksi di database
TX_STATUS=$(npx wrangler d1 execute DB --local --command "SELECT status, amount, type FROM transactions WHERE id = '${TX_ID}';" | grep -o '"status": "[^"]*' | cut -d'"' -f4)
if [ "${TX_STATUS}" != "pending" ]; then
  echo "❌ Expected pending status in DB, got: ${TX_STATUS}"
  exit 1
fi
echo "✅ Transaction correctly recorded with status='pending'."

echo "=== 3. Test Midtrans Webhook Notification (Settlement / Success) ==="
WEBHOOK_PAYLOAD=$(cat <<EOF
{
  "order_id": "${TX_ID}",
  "status_code": "200",
  "gross_amount": "99000.00",
  "signature_key": "dummy_signature_in_mock_env",
  "transaction_status": "settlement",
  "fraud_status": "accept",
  "transaction_id": "midtrans_tx_12345"
}
EOF
)

WEBHOOK_RES=$(app_curl -s -X POST -H "Content-Type: application/json" -d "${WEBHOOK_PAYLOAD}" "${BASE_URL}/api/webhooks/midtrans")
echo "Webhook settlement response: ${WEBHOOK_RES}"

# Verifikasi status transaksi & plan undangan setelah settlement
INV_PLAN=$(npx wrangler d1 execute DB --local --command "SELECT plan, status FROM invitations WHERE id = 'inv_p7_pay';" | grep -o '"plan": "[^"]*' | cut -d'"' -f4)
if [ "${INV_PLAN}" != "paid" ]; then
  echo "❌ Invitation plan was not upgraded to paid! Plan is: ${INV_PLAN}"
  exit 1
fi
echo "✅ Invitation successfully upgraded to plan='paid'."

echo "=== 4. Test Webhook Idempotency (Kirim Ulang Webhook Identik) ==="
WEBHOOK_RES_2=$(app_curl -s -X POST -H "Content-Type: application/json" -d "${WEBHOOK_PAYLOAD}" "${BASE_URL}/api/webhooks/midtrans")
echo "Webhook retry response: ${WEBHOOK_RES_2}"

if ! echo "${WEBHOOK_RES_2}" | grep -q "Idempotent skipped"; then
  echo "❌ Webhook idempotency failed! Expected 'Idempotent skipped'."
  exit 1
fi
echo "✅ Webhook idempotency passed: repeated notification skipped safely."

echo "=== 5. Test Webhook Handling: Expired and Failed Payment ==="
# Buat transaksi renewal pending untuk diuji expire & fail
RENEW_RES=$(app_curl -s -X POST -H "Cookie: ${AUTH_COOKIE}" "${BASE_URL}/api/invitations/inv_p7_pay/renew-payment")
TX_RENEW_ID=$(echo "${RENEW_RES}" | grep -o '"transaction_id":"[^"]*' | cut -d'"' -f4)

EXPIRE_PAYLOAD=$(cat <<EOF
{
  "order_id": "${TX_RENEW_ID}",
  "status_code": "200",
  "gross_amount": "99000.00",
  "signature_key": "dummy_signature",
  "transaction_status": "expire",
  "fraud_status": "accept"
}
EOF
)
EXPIRE_RES=$(app_curl -s -X POST -H "Content-Type: application/json" -d "${EXPIRE_PAYLOAD}" "${BASE_URL}/api/webhooks/midtrans")
echo "Webhook expire response: ${EXPIRE_RES}"

TX_RENEW_STATUS=$(npx wrangler d1 execute DB --local --command "SELECT status FROM transactions WHERE id = '${TX_RENEW_ID}';" | grep -o '"status": "[^"]*' | cut -d'"' -f4)
if [ "${TX_RENEW_STATUS}" != "expired" ]; then
  echo "❌ Expected expired status for renewed tx, got: ${TX_RENEW_STATUS}"
  exit 1
fi
echo "✅ Payment expired status handled correctly."

echo "=== 6. Test User Transaction History (JSON API & HTML UI) ==="
TX_LIST_RES=$(app_curl -s -H "Cookie: ${AUTH_COOKIE}" "${BASE_URL}/api/transactions")
echo "Transactions JSON count: $(echo "${TX_LIST_RES}" | grep -o '"id":' | wc -l)"

if ! echo "${TX_LIST_RES}" | grep -q "${TX_ID}"; then
  echo "❌ Transaction ${TX_ID} not found in user transaction list!"
  exit 1
fi
echo "✅ User transaction list API passed."

UI_RES=$(app_curl -s -H "Cookie: ${AUTH_COOKIE}" "${BASE_URL}/dashboard/transactions")
if ! echo "${UI_RES}" | grep -q "Riwayat Transaksi & Pembayaran"; then
  echo "❌ Transaction history HTML page failed to render!"
  exit 1
fi
echo "✅ Transaction history HTML view rendered successfully."

echo "=== 7. Check Webhook Logs Table ==="
LOG_COUNT=$(npx wrangler d1 execute DB --local --command "SELECT count(*) as count FROM webhook_logs;" | grep -o '"count": [0-9]*' | cut -d' ' -f2)
echo "Total webhook logs recorded: ${LOG_COUNT}"
if [ "${LOG_COUNT}" -lt 3 ]; then
  echo "❌ Webhook logs were not recorded properly!"
  exit 1
fi
echo "✅ Webhook logs correctly persisted for debugging & auditing."

echo ""
echo "🎉 ALL PHASE 7 TESTS PASSED CLEANLY! 🎉"
