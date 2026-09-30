import type { LimitsSetting, Invitation } from "../db/types";
import { getSetting } from "../db/settings";

export const DEFAULT_LIMITS: LimitsSetting = {
  max_draft_per_account: 5,
  free: {
    active_days: 14,
    max_active_invitations: 1,
    watermark: true,
    max_rsvps: 20,
    max_photos: 3,
    allow_music: false,
    allow_gift: false,
    allow_export_csv: false,
  },
  paid: {
    active_days: 365,
    watermark: false,
    max_rsvps: null,
    max_photos: 20,
    allow_music: true,
    allow_gift: true,
    allow_export_csv: true,
  },
};

/**
 * Mendapatkan konfigurasi batas paket dari settings
 */
export async function getPlanLimits(db: D1Database): Promise<LimitsSetting> {
  const limits = await getSetting<LimitsSetting>(db, "limits", DEFAULT_LIMITS);
  return limits || DEFAULT_LIMITS;
}

/**
 * Helper getLimits(plan) dari settings sesuai PRD & TODO Fase 6
 */
export async function getLimits(
  db: D1Database,
  plan: "free" | "paid" = "free"
): Promise<LimitsSetting["free"] | LimitsSetting["paid"]> {
  const allLimits = await getPlanLimits(db);
  return plan === "paid" ? allLimits.paid : allLimits.free;
}

/**
 * Memeriksa apakah user masih diperbolehkan membuat draft baru (maksimal 5 draft)
 */
export async function canCreateDraft(
  db: D1Database,
  userId: string
): Promise<{ allowed: boolean; currentCount: number; maxAllowed: number }> {
  const limits = await getPlanLimits(db);
  const maxAllowed = limits.max_draft_per_account || 5;

  const row = await db
    .prepare(
      `SELECT COUNT(*) as count
       FROM invitations
       WHERE user_id = ? AND status = 'draft' AND deleted_at IS NULL`
    )
    .bind(userId)
    .first<{ count: number }>();

  const currentCount = row?.count || 0;
  return {
    allowed: currentCount < maxAllowed,
    currentCount,
    maxAllowed,
  };
}

/**
 * Memeriksa apakah user boleh mempublikasikan undangan berstatus free (maks 1 undangan free aktif)
 */
export async function canPublishFree(
  db: D1Database,
  userId: string,
  invitationId?: string
): Promise<{ allowed: boolean; activeCount: number }> {
  let query = `
    SELECT COUNT(*) as count
    FROM invitations
    WHERE user_id = ? AND plan = 'free' AND status = 'active' AND deleted_at IS NULL
  `;
  const params: unknown[] = [userId];

  if (invitationId) {
    query += " AND id != ?";
    params.push(invitationId);
  }

  const row = await db
    .prepare(query)
    .bind(...params)
    .first<{ count: number }>();

  const activeCount = row?.count || 0;
  return {
    allowed: activeCount < 1,
    activeCount,
  };
}

/**
 * Menghitung sisa masa aktif undangan dalam hari dan status kedaluwarsa
 */
export function calculateRemainingActiveTime(expiresAtIso: string | null): {
  isExpired: boolean;
  remainingDays: number;
  remainingHours: number;
} {
  if (!expiresAtIso) {
    return { isExpired: false, remainingDays: 0, remainingHours: 0 };
  }

  const now = Date.now();
  const expires = new Date(expiresAtIso).getTime();
  const diffMs = expires - now;

  if (diffMs <= 0) {
    return { isExpired: true, remainingDays: 0, remainingHours: 0 };
  }

  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const remainingDays = Math.floor(totalHours / 24);
  const remainingHours = totalHours % 24;

  return {
    isExpired: false,
    remainingDays,
    remainingHours,
  };
}
