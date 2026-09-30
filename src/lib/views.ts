/**
 * Counter view harian untuk undangan publik
 * Disimpan di tabel invitation_views (compound PK: invitation_id, view_date)
 */
export async function incrementInvitationView(
  db: D1Database,
  invitationId: string
): Promise<void> {
  const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD

  try {
    await db
      .prepare(
        `INSERT INTO invitation_views (invitation_id, view_date, count)
         VALUES (?, ?, 1)
         ON CONFLICT(invitation_id, view_date) DO UPDATE SET count = count + 1`
      )
      .bind(invitationId, today)
      .run();

    await db
      .prepare(
        "UPDATE invitations SET view_count = view_count + 1 WHERE id = ?"
      )
      .bind(invitationId)
      .run();
  } catch (err) {
    console.error("Gagal mencatat view count:", err);
  }
}
