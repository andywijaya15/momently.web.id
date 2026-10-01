import { Hono } from "hono";
import type { AppContext } from "../types";
import { requireAuth, requireAdmin } from "../lib/auth";
import { purgeInvitationCache } from "../lib/cache";
import { renderAdminDashboard } from "../views/admin";
import type { Template, User, Invitation, Transaction } from "../db/types";

export const admin = new Hono<AppContext>();

// Semua rute admin dilindungi oleh requireAuth dan requireAdmin
admin.use("*", requireAuth, requireAdmin);

/**
 * GET /admin
 * Tampilan Dashboard Admin & CMS Template
 */
admin.get("/", async (c) => {
  const user = c.get("user")!;

  // 1. Ambil templates
  const tplRes = await c.env.DB.prepare(
    "SELECT * FROM templates ORDER BY sort_order ASC, created_at DESC"
  ).all<Template>();
  const templates = tplRes.results || [];

  // 2. Ambil users beserta jumlah undangan yang dimiliki
  const usersRes = await c.env.DB.prepare(
    `SELECT u.*, COUNT(i.id) as invitation_count
     FROM users u
     LEFT JOIN invitations i ON u.id = i.user_id AND i.deleted_at IS NULL
     GROUP BY u.id
     ORDER BY u.created_at DESC`
  ).all<User & { invitation_count: number }>();
  const users = usersRes.results || [];

  // 3. Ambil invitations dengan info pemilik
  const invRes = await c.env.DB.prepare(
    `SELECT i.*, u.email as user_email, t.name as template_name
     FROM invitations i
     LEFT JOIN users u ON i.user_id = u.id
     LEFT JOIN templates t ON i.template_id = t.id
     WHERE i.deleted_at IS NULL
     ORDER BY i.created_at DESC`
  ).all<Invitation & { user_email: string; template_name: string }>();
  const invitations = invRes.results || [];

  // 4. Ambil transaksi
  const txRes = await c.env.DB.prepare(
    `SELECT t.*, u.email as user_email, i.title as invitation_title
     FROM transactions t
     LEFT JOIN users u ON t.user_id = u.id
     LEFT JOIN invitations i ON t.invitation_id = i.id
     ORDER BY t.created_at DESC`
  ).all<Transaction & { user_email: string; invitation_title: string }>();
  const transactions = txRes.results || [];

  // 5. Ambil settings
  const settingsRes = await c.env.DB.prepare(
    "SELECT key, value_json FROM settings"
  ).all<{ key: string; value_json: string }>();
  const settings: Record<string, string> = {};
  for (const s of settingsRes.results || []) {
    settings[s.key] = s.value_json;
  }

  return c.html(
    renderAdminDashboard(
      {
        user,
        templates,
        users,
        invitations,
        transactions,
        settings,
      },
      c.get("lang"),
      c.get("t")
    )
  );
});

/**
 * GET /admin/api/templates
 * Mengambil daftar template
 */
admin.get("/api/templates", async (c) => {
  const rows = await c.env.DB.prepare(
    "SELECT * FROM templates ORDER BY sort_order ASC, created_at DESC"
  ).all<Template>();

  return c.json({ success: true, data: rows.results || [] });
});

/**
 * POST /admin/api/templates
 * Membuat template baru
 */
admin.post("/api/templates", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) {
    return c.json({ success: false, error: { message: "Data tidak valid." } }, 400);
  }

  const {
    name,
    description,
    event_type,
    base_layout,
    config_json,
    sort_order = 0,
    is_premium = 0,
    is_active = 1,
  } = body as Partial<Template>;

  if (!name || !event_type || !base_layout || !config_json) {
    return c.json(
      { success: false, error: { message: "Field name, event_type, base_layout, dan config_json wajib diisi." } },
      400
    );
  }

  // Validasi config_json adalah string JSON valid
  try {
    JSON.parse(config_json);
  } catch {
    return c.json(
      { success: false, error: { message: "config_json harus berupa JSON yang valid." } },
      400
    );
  }

  const id = "tpl_" + crypto.randomUUID().replace(/-/g, "").substring(0, 10);
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO templates (
      id, name, description, event_type, base_layout, config_json,
      version, is_premium, is_active, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      name.trim(),
      description ? description.trim() : null,
      event_type,
      base_layout.trim(),
      config_json,
      is_premium ? 1 : 0,
      is_active ? 1 : 0,
      sort_order,
      now,
      now
    )
    .run();

  return c.json({
    success: true,
    message: "Template baru berhasil dibuat.",
    data: { id, name, event_type, version: 1 },
  });
});

/**
 * PUT /admin/api/templates/:id
 * Mengupdate template (menaikkan versi secara otomatis)
 */
admin.put("/api/templates/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  if (!body) {
    return c.json({ success: false, error: { message: "Data tidak valid." } }, 400);
  }

  const existing = await c.env.DB.prepare(
    "SELECT * FROM templates WHERE id = ?"
  )
    .bind(id)
    .first<Template>();

  if (!existing) {
    return c.json({ success: false, error: { message: "Template tidak ditemukan." } }, 404);
  }

  const {
    name = existing.name,
    description = existing.description,
    event_type = existing.event_type,
    base_layout = existing.base_layout,
    config_json = existing.config_json,
    sort_order = existing.sort_order,
    is_premium = existing.is_premium,
    is_active = existing.is_active,
  } = body as Partial<Template>;

  try {
    JSON.parse(config_json);
  } catch {
    return c.json(
      { success: false, error: { message: "config_json harus berupa JSON yang valid." } },
      400
    );
  }

  const newVersion = existing.version + 1;
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `UPDATE templates
     SET name = ?, description = ?, event_type = ?, base_layout = ?, config_json = ?,
         sort_order = ?, is_premium = ?, is_active = ?, version = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(
      name.trim(),
      description ? description.trim() : null,
      event_type,
      base_layout.trim(),
      config_json,
      sort_order,
      is_premium ? 1 : 0,
      is_active ? 1 : 0,
      newVersion,
      now,
      id
    )
    .run();

  return c.json({
    success: true,
    message: `Template berhasil diperbarui ke versi ${newVersion}.`,
    data: { id, version: newVersion },
  });
});

/**
 * POST /admin/api/templates/:id/duplicate
 * Menduplikasi template yang ada
 */
admin.post("/api/templates/:id/duplicate", async (c) => {
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(
    "SELECT * FROM templates WHERE id = ?"
  )
    .bind(id)
    .first<Template>();

  if (!existing) {
    return c.json({ success: false, error: { message: "Template tidak ditemukan." } }, 404);
  }

  const newId = "tpl_" + crypto.randomUUID().replace(/-/g, "").substring(0, 10);
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO templates (
      id, name, description, event_type, base_layout, config_json,
      thumbnail_url, version, is_premium, is_active, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?, ?)`
  )
    .bind(
      newId,
      `Salinan ${existing.name}`,
      existing.description,
      existing.event_type,
      existing.base_layout,
      existing.config_json,
      existing.thumbnail_url,
      existing.is_premium,
      existing.sort_order + 1,
      now,
      now
    )
    .run();

  return c.json({
    success: true,
    message: "Template berhasil diduplikat.",
    data: { id: newId, name: `Salinan ${existing.name}` },
  });
});

/**
 * DELETE /admin/api/templates/:id
 * Menghapus template (jika belum dipakai) atau menonaktifkan jika sudah digunakan oleh undangan
 */
admin.delete("/api/templates/:id", async (c) => {
  const id = c.req.param("id");

  const existing = await c.env.DB.prepare(
    "SELECT * FROM templates WHERE id = ?"
  )
    .bind(id)
    .first<Template>();

  if (!existing) {
    return c.json({ success: false, error: { message: "Template tidak ditemukan." } }, 404);
  }

  // Cek apakah template sudah digunakan oleh undangan yang ada
  const usageCheck = await c.env.DB.prepare(
    "SELECT count(*) as count FROM invitations WHERE template_id = ? AND deleted_at IS NULL"
  )
    .bind(id)
    .first<{ count: number }>();

  if (usageCheck && usageCheck.count > 0) {
    // Template sudah dipakai: tidak boleh dihapus dari DB, hanya dinonaktifkan
    await c.env.DB.prepare(
      "UPDATE templates SET is_active = 0, updated_at = ? WHERE id = ?"
    )
      .bind(new Date().toISOString(), id)
      .run();

    return c.json({
      success: true,
      message: `Template ini digunakan oleh ${usageCheck.count} undangan. Template telah dinonaktifkan (is_active = 0) agar tidak merusak undangan yang ada.`,
      data: { id, is_active: 0 },
    });
  }

  // Template belum digunakan: aman untuk dihapus
  await c.env.DB.prepare("DELETE FROM templates WHERE id = ?").bind(id).run();

  return c.json({
    success: true,
    message: "Template berhasil dihapus permanen.",
    data: { id },
  });
});

/**
 * POST /admin/api/templates/:id/assets
 * Mengunggah thumbnail atau aset template ke bucket R2 (templates/{id}/...)
 */
admin.post("/api/templates/:id/assets", async (c) => {
  const id = c.req.param("id");

  const existing = await c.env.DB.prepare(
    "SELECT * FROM templates WHERE id = ?"
  )
    .bind(id)
    .first<Template>();

  if (!existing) {
    return c.json({ success: false, error: { message: "Template tidak ditemukan." } }, 404);
  }

  const formData = await c.req.parseBody().catch(() => null);
  const file = formData?.file;

  if (!file || !(file instanceof File)) {
    return c.json(
      { success: false, error: { message: "File gambar wajib diunggah." } },
      400
    );
  }

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/svg+xml",
  ];
  if (!allowedTypes.includes(file.type)) {
    return c.json(
      {
        success: false,
        error: { message: "Format file tidak didukung. Gunakan JPG, PNG, WebP, atau SVG." },
      },
      400
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", arrayBuffer);
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const ext = file.name.split(".").pop() || "webp";
  const r2Key = `templates/${id}/${hashHex}.${ext}`;

  await c.env.BUCKET.put(r2Key, arrayBuffer, {
    httpMetadata: {
      contentType: file.type,
    },
  });

  const cdnUrl = `https://cdn.momently.web.id/${r2Key}`;

  // Update thumbnail_url template
  await c.env.DB.prepare(
    "UPDATE templates SET thumbnail_url = ?, updated_at = ? WHERE id = ?"
  )
    .bind(cdnUrl, new Date().toISOString(), id)
    .run();

  return c.json({
    success: true,
    message: "Aset template berhasil diunggah ke R2.",
    data: {
      key: r2Key,
      url: cdnUrl,
    },
  });
});

/**
 * POST /admin/api/users/:id/role
 * Mengubah role pengguna (admin <-> user)
 */
admin.post("/api/users/:id/role", async (c) => {
  const currentAdmin = c.get("user")!;
  const targetUserId = c.req.param("id");

  if (currentAdmin.id === targetUserId) {
    return c.json(
      { success: false, error: { message: "Anda tidak dapat mengubah role akun Anda sendiri." } },
      400
    );
  }

  const body = await c.req.json().catch(() => null);
  const newRole = body?.role;

  if (newRole !== "admin" && newRole !== "user") {
    return c.json(
      { success: false, error: { message: "Role harus berupa 'admin' atau 'user'." } },
      400
    );
  }

  await c.env.DB.prepare("UPDATE users SET role = ? WHERE id = ?")
    .bind(newRole, targetUserId)
    .run();

  return c.json({
    success: true,
    message: `Role pengguna berhasil diubah menjadi ${newRole}.`,
    data: { userId: targetUserId, role: newRole },
  });
});

/**
 * POST /admin/api/invitations/:id/status
 * Moderasi undangan: suspend atau aktifkan kembali
 */
admin.post("/api/invitations/:id/status", async (c) => {
  const invitationId = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const newStatus = body?.status;

  const validStatuses = ["active", "suspended", "draft", "expired"];
  if (!validStatuses.includes(newStatus)) {
    return c.json(
      { success: false, error: { message: `Status tidak valid. Pilihan: ${validStatuses.join(", ")}` } },
      400
    );
  }

  const inv = await c.env.DB.prepare("SELECT * FROM invitations WHERE id = ?")
    .bind(invitationId)
    .first<Invitation>();

  if (!inv) {
    return c.json({ success: false, error: { message: "Undangan tidak ditemukan." } }, 404);
  }

  await c.env.DB.prepare("UPDATE invitations SET status = ? WHERE id = ?")
    .bind(newStatus, invitationId)
    .run();

  if (inv.slug) {
    await purgeInvitationCache(inv.slug);
  }

  return c.json({
    success: true,
    message: `Status undangan berhasil diubah menjadi ${newStatus}.`,
    data: { id: invitationId, status: newStatus },
  });
});

/**
 * POST /admin/api/settings
 * Memperbarui pengaturan platform (pricing, limits, reserved_slugs, banned_words)
 */
admin.post("/api/settings", async (c) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, string> | null;
  if (!body) {
    return c.json({ success: false, error: { message: "Data tidak valid." } }, 400);
  }

  const allowedKeys = ["pricing", "limits", "reserved_slugs", "banned_words"];
  const now = new Date().toISOString();

  for (const key of allowedKeys) {
    if (body[key] !== undefined) {
      // Validasi JSON
      try {
        JSON.parse(body[key]);
      } catch {
        return c.json(
          { success: false, error: { message: `Nilai pengaturan untuk '${key}' bukan JSON valid.` } },
          400
        );
      }

      await c.env.DB.prepare(
        `INSERT INTO settings (key, value_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
        .bind(key, body[key], now)
        .run();
    }
  }

  return c.json({
    success: true,
    message: "Pengaturan platform berhasil disimpan.",
  });
});
