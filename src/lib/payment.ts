import type { D1Database } from "@cloudflare/workers-types";
import type { Transaction, PricingSetting } from "../db/types";

export interface MidtransSnapResponse {
  token: string;
  redirect_url: string;
}

export interface CreatePaymentParams {
  transactionId: string;
  amount: number;
  userName: string;
  userEmail: string;
  itemName: string;
  itemType: "upgrade" | "perpanjang";
}

/**
 * Mendapatkan konfigurasi harga dari database settings
 */
export async function getUpgradePrice(db: D1Database): Promise<number> {
  const row = await db
    .prepare("SELECT value_json FROM settings WHERE key = 'pricing'")
    .first<{ value_json: string }>();

  if (row && row.value_json) {
    try {
      const pricing = JSON.parse(row.value_json) as PricingSetting;
      if (typeof pricing.upgrade_price === "number") {
        return pricing.upgrade_price;
      }
    } catch {
      // Fallback default
    }
  }
  return 99000;
}

/**
 * Menghitung verifikasi signature SHA-512 dari payload notifikasi Midtrans
 * signature_key = SHA512(order_id + status_code + gross_amount + ServerKey)
 */
export async function verifyMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string,
  receivedSignature: string
): Promise<boolean> {
  if (!serverKey || !receivedSignature) {
    return false;
  }
  const payload = `${orderId}${statusCode}${grossAmount}${serverKey}`;
  const digest = await crypto.subtle.digest(
    "SHA-512",
    new TextEncoder().encode(payload)
  );
  const hashArray = Array.from(new Uint8Array(digest));
  const calculated = hashArray
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return calculated.toLowerCase() === receivedSignature.toLowerCase();
}

/**
 * Membuat transaksi Snap di Midtrans
 */
export async function createMidtransTransaction(
  serverKey: string | undefined,
  isProduction: boolean,
  params: CreatePaymentParams
): Promise<MidtransSnapResponse> {
  // Jika serverKey tidak dikonfigurasi atau sedang berjalan di local dev / test mock
  if (!serverKey || serverKey.startsWith("mock_") || serverKey === "test") {
    return {
      token: `snap_mock_${params.transactionId}`,
      redirect_url: `https://app.sandbox.midtrans.com/snap/v2/vtweb/mock_${params.transactionId}`,
    };
  }

  const endpoint = isProduction
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";

  const authHeader = `Basic ${btoa(serverKey + ":")}`;

  const payload = {
    transaction_details: {
      order_id: params.transactionId,
      gross_amount: params.amount,
    },
    customer_details: {
      first_name: params.userName,
      email: params.userEmail,
    },
    item_details: [
      {
        id: params.itemType,
        price: params.amount,
        quantity: 1,
        name: params.itemName,
      },
    ],
  };

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: authHeader,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Midtrans API error (${response.status}): ${errorText}`);
  }

  return (await response.json()) as MidtransSnapResponse;
}

/**
 * Mencatat log webhook ke tabel webhook_logs
 */
export async function logWebhookEvent(
  db: D1Database,
  provider: string,
  eventType: string | null,
  payloadJson: string,
  status: string,
  errorMessage: string | null = null
): Promise<string> {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO webhook_logs (id, provider, event_type, payload_json, status, error_message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, provider, eventType, payloadJson, status, errorMessage, createdAt)
    .run();

  return id;
}
