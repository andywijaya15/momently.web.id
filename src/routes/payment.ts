import { Hono } from "hono";
import type { AppContext } from "../types";
import { requireAuth } from "../lib/auth";
import {
  getUpgradePrice,
  verifyMidtransSignature,
  createMidtransTransaction,
  logWebhookEvent,
} from "../lib/payment";
import { purgeInvitationCache } from "../lib/cache";
import type { Invitation, Transaction } from "../db/types";

export const payment = new Hono<AppContext>();

/**
 * POST /api/invitations/:id/upgrade
 * Inisiasi pembayaran upgrade paket undangan dari Free ke Paid
 */
payment.post("/api/invitations/:id/upgrade", requireAuth, async (c) => {
  const user = c.get("user")!;
  const invitationId = c.req.param("id");

  const invitation = await c.env.DB.prepare(
    "SELECT * FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(invitationId, user.id)
    .first<Invitation>();

  if (!invitation) {
    return c.json(
      {
        success: false,
        error: { message: "Undangan tidak ditemukan." },
      },
      404
    );
  }

  if (invitation.plan === "paid" && invitation.status === "active") {
    return c.json(
      {
        success: false,
        error: {
          code: "ALREADY_PAID",
          message:
            "Undangan ini sudah berada di paket Paid dan masih aktif. Gunakan perpanjangan jika ingin menambah masa aktif.",
        },
      },
      400
    );
  }

  const amount = await getUpgradePrice(c.env.DB);
  const transactionId = crypto.randomUUID();
  const now = new Date().toISOString();

  // Simpan record transaksi pending
  await c.env.DB.prepare(
    `INSERT INTO transactions (id, user_id, invitation_id, type, amount, provider, status, created_at)
     VALUES (?, ?, ?, 'upgrade', ?, 'midtrans', 'pending', ?)`
  )
    .bind(transactionId, user.id, invitation.id, amount, now)
    .run();

  const isProduction = c.env.MIDTRANS_IS_PRODUCTION === "true";
  const snapResponse = await createMidtransTransaction(
    c.env.MIDTRANS_SERVER_KEY || c.env.PAYMENT_SECRET_KEY,
    isProduction,
    {
      transactionId,
      amount,
      userName: user.name,
      userEmail: user.email,
      itemName: `Upgrade Paket Paid: ${invitation.title}`,
      itemType: "upgrade",
    }
  );

  return c.json({
    success: true,
    message: "Transaksi pembayaran upgrade berhasil dibuat.",
    data: {
      transaction_id: transactionId,
      amount,
      token: snapResponse.token,
      redirect_url: snapResponse.redirect_url,
    },
  });
});

/**
 * POST /api/invitations/:id/renew-payment
 * Inisiasi pembayaran perpanjangan masa aktif (renewal) untuk undangan yang expired atau mendekati expired
 */
payment.post("/api/invitations/:id/renew-payment", requireAuth, async (c) => {
  const user = c.get("user")!;
  const invitationId = c.req.param("id");

  const invitation = await c.env.DB.prepare(
    "SELECT * FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(invitationId, user.id)
    .first<Invitation>();

  if (!invitation) {
    return c.json(
      {
        success: false,
        error: { message: "Undangan tidak ditemukan." },
      },
      404
    );
  }

  const amount = await getUpgradePrice(c.env.DB);
  const transactionId = crypto.randomUUID();
  const now = new Date().toISOString();

  // Simpan record transaksi renewal pending
  await c.env.DB.prepare(
    `INSERT INTO transactions (id, user_id, invitation_id, type, amount, provider, status, created_at)
     VALUES (?, ?, ?, 'perpanjang', ?, 'midtrans', 'pending', ?)`
  )
    .bind(transactionId, user.id, invitation.id, amount, now)
    .run();

  const isProduction = c.env.MIDTRANS_IS_PRODUCTION === "true";
  const snapResponse = await createMidtransTransaction(
    c.env.MIDTRANS_SERVER_KEY || c.env.PAYMENT_SECRET_KEY,
    isProduction,
    {
      transactionId,
      amount,
      userName: user.name,
      userEmail: user.email,
      itemName: `Perpanjangan Masa Aktif: ${invitation.title}`,
      itemType: "perpanjang",
    }
  );

  return c.json({
    success: true,
    message: "Transaksi pembayaran perpanjangan berhasil dibuat.",
    data: {
      transaction_id: transactionId,
      amount,
      token: snapResponse.token,
      redirect_url: snapResponse.redirect_url,
    },
  });
});

/**
 * POST /api/invitations/:id/instant-upgrade
 * Upgrade paket undangan langsung ke Paid (Instant upgrade tanpa payment gateway eksternal)
 */
payment.post("/api/invitations/:id/instant-upgrade", requireAuth, async (c) => {
  const user = c.get("user")!;
  const invitationId = c.req.param("id");

  const invitation = await c.env.DB.prepare(
    "SELECT * FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(invitationId, user.id)
    .first<Invitation>();

  if (!invitation) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const newExpiresAt = new Date(
    now.getTime() + 365 * 24 * 3600 * 1000
  ).toISOString();
  const txId = crypto.randomUUID();

  // Catat transaksi instant upgrade success
  await c.env.DB.prepare(
    `INSERT INTO transactions (id, user_id, invitation_id, type, amount, provider, status, paid_at, created_at)
     VALUES (?, ?, ?, 'upgrade', 99000, 'instant_mock', 'success', ?, ?)`
  )
    .bind(txId, user.id, invitation.id, nowIso, nowIso)
    .run();

  // Update status undangan
  const newStatus =
    invitation.status === "expired" ? "active" : invitation.status;
  await c.env.DB.prepare(
    `UPDATE invitations 
     SET plan = 'paid', status = ?, expires_at = ?
     WHERE id = ?`
  )
    .bind(newStatus, newExpiresAt, invitation.id)
    .run();

  if (invitation.slug) {
    await purgeInvitationCache(invitation.slug);
  }

  return c.json({
    success: true,
    message: "Undangan berhasil ditingkatkan ke paket Paid.",
    data: {
      id: invitation.id,
      plan: "paid",
      status: newStatus,
      expires_at: newExpiresAt,
    },
  });
});

/**
 * POST /api/webhooks/midtrans
 * Endpoint Webhook notifikasi pembayaran dari Midtrans (IDEMPOTENT)
 */
payment.post("/api/webhooks/midtrans", async (c) => {
  const payload = await c.req.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return c.json({ success: false, error: { message: "Payload webhook tidak valid." } }, 400);
  }

  const payloadStr = JSON.stringify(payload);
  const orderId = String(payload.order_id || "");
  const statusCode = String(payload.status_code || "");
  const grossAmount = String(payload.gross_amount || "");
  const signatureKey = String(payload.signature_key || "");
  const transactionStatus = String(payload.transaction_status || "");
  const fraudStatus = String(payload.fraud_status || "");
  const providerRef = String(payload.transaction_id || "");

  // Catat webhook log status processing
  const logId = await logWebhookEvent(
    c.env.DB,
    "midtrans",
    transactionStatus,
    payloadStr,
    "processing"
  );

  // Verifikasi signature jika MIDTRANS_SERVER_KEY dikonfigurasi
  const serverKey = c.env.MIDTRANS_SERVER_KEY || c.env.PAYMENT_SECRET_KEY;
  if (serverKey && !serverKey.startsWith("mock_") && serverKey !== "test") {
    const isValidSignature = await verifyMidtransSignature(
      orderId,
      statusCode,
      grossAmount,
      serverKey,
      signatureKey
    );

    if (!isValidSignature) {
      await c.env.DB.prepare(
        "UPDATE webhook_logs SET status = 'signature_invalid', error_message = 'Signature key tidak valid' WHERE id = ?"
      )
        .bind(logId)
        .run();

      return c.json(
        { success: false, error: { message: "Signature verification failed." } },
        403
      );
    }
  }

  // Cari transaksi di database
  const transaction = await c.env.DB.prepare(
    "SELECT * FROM transactions WHERE id = ?"
  )
    .bind(orderId)
    .first<Transaction>();

  if (!transaction) {
    await c.env.DB.prepare(
      "UPDATE webhook_logs SET status = 'transaction_not_found', error_message = ? WHERE id = ?"
    )
      .bind(`Transaksi dengan order_id ${orderId} tidak ditemukan.`, logId)
      .run();

    return c.json(
      { success: false, error: { message: "Transaksi tidak ditemukan." } },
      404
    );
  }

  // IDEMPOTENCY CHECK: Jika transaksi sudah berstatus success, abaikan pemrosesan ulang
  if (transaction.status === "success") {
    await c.env.DB.prepare(
      "UPDATE webhook_logs SET status = 'idempotent_skipped' WHERE id = ?"
    )
      .bind(logId)
      .run();

    return c.json({
      success: true,
      message: "Transaksi sudah berhasil diproses sebelumnya (Idempotent skipped).",
      data: { transaction_id: transaction.id, status: transaction.status },
    });
  }

  const now = new Date();
  const nowIso = now.toISOString();

  // Evaluasi status pembayaran
  const isPaymentSuccess =
    transactionStatus === "settlement" ||
    (transactionStatus === "capture" && fraudStatus === "accept");

  if (isPaymentSuccess) {
    // 1. Update transaksi ke success
    await c.env.DB.prepare(
      `UPDATE transactions 
       SET status = 'success', paid_at = ?, provider_ref = ?
       WHERE id = ?`
    )
      .bind(nowIso, providerRef || null, transaction.id)
      .run();

    // 2. Ambil data undangan
    const invitation = await c.env.DB.prepare(
      "SELECT * FROM invitations WHERE id = ?"
    )
      .bind(transaction.invitation_id)
      .first<Invitation>();

    if (invitation) {
      // Hitung tanggal kedaluwarsa baru (+365 hari)
      let newExpiresAt: string;
      if (invitation.expires_at) {
        const currentExp = new Date(invitation.expires_at);
        if (currentExp.getTime() > now.getTime()) {
          // Jika masih aktif, tambah 365 hari dari sisa masa aktif
          newExpiresAt = new Date(
            currentExp.getTime() + 365 * 24 * 3600 * 1000
          ).toISOString();
        } else {
          // Jika sudah lewat, 365 hari dari sekarang
          newExpiresAt = new Date(
            now.getTime() + 365 * 24 * 3600 * 1000
          ).toISOString();
        }
      } else {
        newExpiresAt = new Date(
          now.getTime() + 365 * 24 * 3600 * 1000
        ).toISOString();
      }

      // Update undangan ke paket paid & pastikan status active jika tadinya expired
      const newStatus =
        invitation.status === "expired" ? "active" : invitation.status;

      await c.env.DB.prepare(
        `UPDATE invitations 
         SET plan = 'paid', status = ?, expires_at = ?
         WHERE id = ?`
      )
        .bind(newStatus, newExpiresAt, invitation.id)
        .run();

      // Hapus cache publik agar status paid & fitur baru langsung aktif
      if (invitation.slug) {
        await purgeInvitationCache(invitation.slug);
      }
    }

    // Update log
    await c.env.DB.prepare(
      "UPDATE webhook_logs SET status = 'success' WHERE id = ?"
    )
      .bind(logId)
      .run();

    return c.json({
      success: true,
      message: "Pembayaran berhasil diverifikasi dan paket undangan telah diupgrade.",
      data: {
        transaction_id: transaction.id,
        invitation_id: transaction.invitation_id,
        status: "success",
      },
    });
  } else if (transactionStatus === "expire") {
    await c.env.DB.prepare(
      "UPDATE transactions SET status = 'expired' WHERE id = ?"
    )
      .bind(transaction.id)
      .run();

    await c.env.DB.prepare(
      "UPDATE webhook_logs SET status = 'payment_expired' WHERE id = ?"
    )
      .bind(logId)
      .run();

    return c.json({
      success: true,
      message: "Status transaksi diubah menjadi expired.",
      data: { transaction_id: transaction.id, status: "expired" },
    });
  } else if (transactionStatus === "deny" || transactionStatus === "cancel") {
    await c.env.DB.prepare(
      "UPDATE transactions SET status = 'failed' WHERE id = ?"
    )
      .bind(transaction.id)
      .run();

    await c.env.DB.prepare(
      "UPDATE webhook_logs SET status = 'payment_failed' WHERE id = ?"
    )
      .bind(logId)
      .run();

    return c.json({
      success: true,
      message: "Status transaksi diubah menjadi failed.",
      data: { transaction_id: transaction.id, status: "failed" },
    });
  }

  // Status pending atau lainnya
  await c.env.DB.prepare(
    "UPDATE webhook_logs SET status = 'pending_unaltered' WHERE id = ?"
  )
    .bind(logId)
    .run();

  return c.json({
    success: true,
    message: `Notifikasi transaksi dengan status ${transactionStatus} diterima.`,
    data: { transaction_id: transaction.id, status: transaction.status },
  });
});

/**
 * GET /api/transactions
 * Mengambil daftar riwayat transaksi pengguna saat ini
 */
payment.get("/api/transactions", requireAuth, async (c) => {
  const user = c.get("user")!;

  const rows = await c.env.DB.prepare(
    `SELECT t.*, i.slug as invitation_slug, i.title as invitation_title
     FROM transactions t
     LEFT JOIN invitations i ON t.invitation_id = i.id
     WHERE t.user_id = ?
     ORDER BY t.created_at DESC`
  )
    .bind(user.id)
    .all();

  return c.json({
    success: true,
    data: rows.results,
  });
});

/**
 * GET /dashboard/transactions
 * Tampilan UI Riwayat Transaksi Pengguna (Design tokens: DESIGN.md)
 */
payment.get("/dashboard/transactions", requireAuth, async (c) => {
  const user = c.get("user")!;

  const rows = await c.env.DB.prepare(
    `SELECT t.*, i.slug as invitation_slug, i.title as invitation_title
     FROM transactions t
     LEFT JOIN invitations i ON t.invitation_id = i.id
     WHERE t.user_id = ?
     ORDER BY t.created_at DESC`
  )
    .bind(user.id)
    .all<{
      id: string;
      invitation_id: string;
      type: string;
      amount: number;
      provider: string;
      provider_ref: string | null;
      status: string;
      paid_at: string | null;
      created_at: string;
      invitation_slug: string | null;
      invitation_title: string | null;
    }>();

  const transactions = rows.results || [];

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Riwayat Transaksi — Momently</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --color-putty: #c4c3b6;
      --color-ink: #000000;
      --color-bone: #e7e5e4;
      --color-chalk: #ebebeb;
      --color-vellum: #dfdcd5;
      --color-graphite: #595855;
      --color-paper: #ffffff;
      --radius-cards: 9px;
      --radius-buttons: 28.8px;
      --radius-badge: 9999px;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--color-putty);
      color: var(--color-ink);
      font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      min-height: 100vh;
      padding: 32px 16px;
    }
    .container {
      max-width: 800px;
      margin: 0 auto;
      background: var(--color-bone);
      border-radius: var(--radius-cards);
      border: 1px solid var(--color-vellum);
      padding: 32px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 24px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--color-vellum);
    }
    .brand {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 24px;
      font-weight: 600;
      text-decoration: none;
      color: var(--color-ink);
    }
    .back-link {
      font-size: 13px;
      color: var(--color-graphite);
      text-decoration: none;
      padding: 6px 14px;
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-buttons);
      background: var(--color-paper);
    }
    h1 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 22px;
      margin-bottom: 20px;
      font-weight: 500;
    }
    .table-container {
      overflow-x: auto;
      background: var(--color-paper);
      border-radius: var(--radius-cards);
      border: 1px solid var(--color-vellum);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13.5px;
      text-align: left;
    }
    th {
      background: var(--color-chalk);
      padding: 12px 16px;
      font-weight: 600;
      color: var(--color-graphite);
      border-bottom: 1px solid var(--color-vellum);
    }
    td {
      padding: 14px 16px;
      border-bottom: 1px solid var(--color-vellum);
      color: var(--color-ink);
    }
    tr:last-child td {
      border-bottom: none;
    }
    .badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: var(--radius-badge);
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
    }
    .badge-success { background: #dcfce7; color: #15803d; }
    .badge-pending { background: #fef9c3; color: #a16207; }
    .badge-failed { background: #fee2e2; color: #b91c1c; }
    .badge-expired { background: #f3f4f6; color: #4b5563; }
    .empty-state {
      padding: 48px;
      text-align: center;
      color: var(--color-graphite);
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <a href="/" class="brand">Momently</a>
      <a href="/dashboard" class="back-link">← Kembali ke Dashboard</a>
    </div>

    <h1>Riwayat Transaksi & Pembayaran</h1>

    ${
      transactions.length === 0
        ? `<div class="empty-state">Belum ada riwayat transaksi pembayaran.</div>`
        : `<div class="table-container">
        <table>
          <thead>
            <tr>
              <th>ID Transaksi</th>
              <th>Undangan</th>
              <th>Jenis</th>
              <th>Nominal</th>
              <th>Status</th>
              <th>Tanggal</th>
            </tr>
          </thead>
          <tbody>
            ${transactions
              .map((tx) => {
                const dateStr = new Date(tx.created_at).toLocaleDateString(
                  "id-ID",
                  {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  }
                );
                const badgeClass =
                  tx.status === "success"
                    ? "badge-success"
                    : tx.status === "pending"
                    ? "badge-pending"
                    : tx.status === "expired"
                    ? "badge-expired"
                    : "badge-failed";

                return `<tr>
                  <td style="font-family: monospace; font-size: 11px;">${tx.id.substring(
                    0,
                    8
                  )}...</td>
                  <td><strong>${tx.invitation_title || "Undangan"}</strong><br><small style="color: var(--color-graphite);">${tx.invitation_slug || "-"}</small></td>
                  <td>${tx.type === "upgrade" ? "Upgrade Paid" : "Perpanjangan"}</td>
                  <td>Rp ${tx.amount.toLocaleString("id-ID")}</td>
                  <td><span class="badge ${badgeClass}">${tx.status}</span></td>
                  <td style="color: var(--color-graphite);">${dateStr}</td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>`
    }
  </div>
</body>
</html>`;

  return c.html(html);
});
