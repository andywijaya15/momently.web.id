import { purgeInvitationCache } from "./cache";

export interface CronRunResult {
  expiredCount: number;
  releasedCount: number;
  cleanedRsvpsCount: number;
  timestamp: string;
}

/**
 * Mengubah status undangan 'active' yang telah melewati 'expires_at' menjadi 'expired'
 */
export async function expireActiveInvitations(
  db: D1Database,
  nowIso = new Date().toISOString()
): Promise<{ count: number; expiredSlugs: string[] }> {
  // Ambil daftar undangan aktif yang sudah melewati batas waktu kedaluwarsa
  const rows = await db
    .prepare(
      `SELECT id, slug
       FROM invitations
       WHERE status = 'active'
         AND expires_at IS NOT NULL
         AND expires_at <= ?
         AND deleted_at IS NULL`
    )
    .bind(nowIso)
    .all<{ id: string; slug: string }>();

  const expiredInvitations = rows.results || [];
  if (expiredInvitations.length === 0) {
    return { count: 0, expiredSlugs: [] };
  }

  // Update status menjadi 'expired'
  await db
    .prepare(
      `UPDATE invitations
       SET status = 'expired'
       WHERE status = 'active'
         AND expires_at IS NOT NULL
         AND expires_at <= ?
         AND deleted_at IS NULL`
    )
    .bind(nowIso)
    .run();

  // Purge cache publik untuk setiap undangan yang kedaluwarsa
  const expiredSlugs: string[] = [];
  for (const inv of expiredInvitations) {
    expiredSlugs.push(inv.slug);
    await purgeInvitationCache(inv.slug);
  }

  return { count: expiredInvitations.length, expiredSlugs };
}

/**
 * Melepaskan slug dari undangan paket 'free' yang berstatus 'expired' lebih dari 30 hari
 * sesuai aturan anti-squatting di PRD Section 2 & TODO Fase 6
 */
export async function releaseExpiredFreeSlugs(
  db: D1Database,
  nowMs = Date.now()
): Promise<{ count: number; releasedSlugs: string[] }> {
  // Batas 30 hari setelah expired
  const thirtyDaysMs = 30 * 24 * 3600 * 1000;
  const cutoffIso = new Date(nowMs - thirtyDaysMs).toISOString();

  // Cari undangan free expired yang telah melewati 30 hari dan belum dilepas
  const rows = await db
    .prepare(
      `SELECT id, slug
       FROM invitations
       WHERE plan = 'free'
         AND status = 'expired'
         AND expires_at IS NOT NULL
         AND expires_at <= ?
         AND NOT slug LIKE 'released-%'
         AND deleted_at IS NULL`
    )
    .bind(cutoffIso)
    .all<{ id: string; slug: string }>();

  const eligible = rows.results || [];
  if (eligible.length === 0) {
    return { count: 0, releasedSlugs: [] };
  }

  const releasedSlugs: string[] = [];
  for (const inv of eligible) {
    const originalSlug = inv.slug;
    const releasedSlug = `released-${inv.id.slice(0, 8)}-${Date.now()}`;

    await db
      .prepare(
        "UPDATE invitations SET slug = ? WHERE id = ? AND plan = 'free' AND status = 'expired'"
      )
      .bind(releasedSlug, inv.id)
      .run();

    releasedSlugs.push(originalSlug);
    await purgeInvitationCache(originalSlug);
  }

  return { count: eligible.length, releasedSlugs };
}

/**
 * Kebijakan Retensi: Hapus data RSVP 90 hari setelah status 'expired' (PRD Section 4 & Fase 10)
 */
export async function cleanupRetainedRsvps(
  db: D1Database,
  nowMs = Date.now()
): Promise<{ count: number }> {
  // 90 hari dalam milidetik
  const ninetyDaysMs = 90 * 24 * 3600 * 1000;
  const cutoffIso = new Date(nowMs - ninetyDaysMs).toISOString();

  // Hapus RSVP dari undangan yang berstatus 'expired' dan expires_at sudah lewat > 90 hari
  const res = await db
    .prepare(
      `DELETE FROM rsvps
       WHERE invitation_id IN (
         SELECT id FROM invitations
         WHERE status = 'expired'
           AND expires_at IS NOT NULL
           AND expires_at <= ?
       )`
    )
    .bind(cutoffIso)
    .run();

  return { count: res.meta?.changes || 0 };
}

/**
 * Handler utama untuk eksekusi Cron Trigger harian (0 0 * * *)
 */
export async function handleScheduledCron(
  db: D1Database
): Promise<CronRunResult> {
  const timestamp = new Date().toISOString();

  const expireResult = await expireActiveInvitations(db, timestamp);
  const releaseResult = await releaseExpiredFreeSlugs(db);
  const rsvpCleanupResult = await cleanupRetainedRsvps(db);

  console.log(
    `[Cron] Selesai: ${expireResult.count} undangan kedaluwarsa, ${releaseResult.count} slug dilepas, ${rsvpCleanupResult.count} rsvp retensi dihapus.`
  );

  return {
    expiredCount: expireResult.count,
    releasedCount: releaseResult.count,
    cleanedRsvpsCount: rsvpCleanupResult.count,
    timestamp,
  };
}
