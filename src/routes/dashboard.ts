import { Hono } from "hono";
import type { Context } from "hono";
import type { AppContext } from "../types";
import type {
  Invitation,
  Template,
  GalleryPhoto,
  GiftAccount,
  Guest,
  RSVP,
} from "../db/types";
import { requireAuth, requireVerified } from "../lib/auth";
import { validateSlug } from "../lib/slug";
import {
  canCreateDraft,
  canPublishFree,
  calculateRemainingActiveTime,
  getPlanLimits,
} from "../lib/limits";
import { getSetting } from "../db/settings";
import { purgeInvitationCache } from "../lib/cache";
import { handlePublicInvitation } from "./invitation";
import { renderDashboardPage } from "../views/dashboard";
import { renderRSVPManagementPage } from "../views/rsvps";

const dashboard = new Hono<AppContext>();

// Semua endpoint dashboard dan API undangan wajib terautentikasi (kecuali webhooks)
dashboard.use("*", async (c, next) => {
  if (c.req.path.includes("/webhooks/")) {
    await next();
    return;
  }
  return requireAuth(c, next);
});

/**
 * GET /dashboard
 * Merender antarmuka web Dashboard User
 */
dashboard.get("/", async (c) => {
  const user = c.get("user")!;

  const rows = await c.env.DB.prepare(
    `SELECT i.*, t.name as template_name, t.thumbnail_url as template_thumbnail
     FROM invitations i
     LEFT JOIN templates t ON i.template_id = t.id
     WHERE i.user_id = ? AND i.deleted_at IS NULL
     ORDER BY i.created_at DESC`
  )
    .bind(user.id)
    .all<Invitation & { template_name: string; template_thumbnail: string }>();

  const invitations = (rows.results || []).map((inv) => {
    const timeInfo = calculateRemainingActiveTime(inv.expires_at);
    return {
      ...inv,
      remaining_days: timeInfo.remainingDays,
      public_url: `https://${inv.slug}.momently.web.id`,
    };
  });

  const templates = await c.env.DB.prepare(
    "SELECT id, name, description FROM templates WHERE is_active = 1 ORDER BY sort_order ASC"
  ).all<{ id: string; name: string; description: string | null }>();

  return c.html(
    renderDashboardPage(
      user,
      invitations,
      templates.results || [],
      c.get("lang"),
      c.get("t")
    )
  );
});

/**
 * GET /api/templates
 * Mendapatkan daftar template tema yang aktif
 */
dashboard.get("/templates", async (c) => {
  const templates = await c.env.DB.prepare(
    `SELECT id, name, description, event_type, base_layout, thumbnail_url, is_premium, sort_order
     FROM templates
     WHERE is_active = 1
     ORDER BY sort_order ASC`
  ).all<Template>();

  return c.json({
    success: true,
    data: templates.results || [],
  });
});

/**
 * GET /api/invitations/check-slug
 * Memeriksa ketersediaan dan validitas slug secara real-time
 */
dashboard.get("/invitations/check-slug", async (c) => {
  const slug = c.req.query("slug") || "";
  const excludeId = c.req.query("exclude_id");

  const result = await validateSlug(c.env.DB, slug, excludeId);

  return c.json({
    success: true,
    available: result.valid,
    slug: result.normalizedSlug || slug,
    error: result.error || null,
  });
});

/**
 * GET /api/invitations
 * Mendapatkan daftar semua undangan milik user beserta sisa masa aktif
 */
dashboard.get("/invitations", async (c) => {
  const user = c.get("user")!;

  const rows = await c.env.DB.prepare(
    `SELECT i.*, t.name as template_name, t.thumbnail_url as template_thumbnail
     FROM invitations i
     LEFT JOIN templates t ON i.template_id = t.id
     WHERE i.user_id = ? AND i.deleted_at IS NULL
     ORDER BY i.created_at DESC`
  )
    .bind(user.id)
    .all<Invitation & { template_name: string; template_thumbnail: string }>();

  const invitations = (rows.results || []).map((inv) => {
    const timeInfo = calculateRemainingActiveTime(inv.expires_at);
    return {
      ...inv,
      remaining_days: timeInfo.remainingDays,
      remaining_hours: timeInfo.remainingHours,
      is_expired: timeInfo.isExpired,
      public_url: `https://${inv.slug}.momently.web.id`,
    };
  });

  return c.json({
    success: true,
    data: invitations,
  });
});

/**
 * GET /api/invitations/:id
 * Mendapatkan detail lengkap sebuah undangan
 */
dashboard.get("/invitations/:id", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    `SELECT i.*, t.name as template_name, t.config_json as template_config
     FROM invitations i
     LEFT JOIN templates t ON i.template_id = t.id
     WHERE i.id = ? AND i.user_id = ? AND i.deleted_at IS NULL`
  )
    .bind(id, user.id)
    .first<Invitation & { template_name: string; template_config: string }>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  // Ambil galeri foto
  const photos = await c.env.DB.prepare(
    "SELECT * FROM gallery_photos WHERE invitation_id = ? ORDER BY sort_order ASC"
  )
    .bind(id)
    .all<GalleryPhoto>();

  // Ambil gift accounts (rekening/QRIS)
  const gifts = await c.env.DB.prepare(
    "SELECT * FROM gift_accounts WHERE invitation_id = ?"
  )
    .bind(id)
    .all<GiftAccount>();

  // Ambil jumlah tamu
  const guestCount = await c.env.DB.prepare(
    "SELECT COUNT(*) as count FROM guests WHERE invitation_id = ?"
  )
    .bind(id)
    .first<{ count: number }>();

  const timeInfo = calculateRemainingActiveTime(inv.expires_at);

  return c.json({
    success: true,
    data: {
      ...inv,
      remaining_days: timeInfo.remainingDays,
      remaining_hours: timeInfo.remainingHours,
      photos: photos.results || [],
      gift_accounts: gifts.results || [],
      guest_count: guestCount?.count || 0,
      public_url: `https://${inv.slug}.momently.web.id`,
    },
  });
});

/**
 * GET /api/invitations/:id/preview
 * Menampilkan preview identik halaman publik untuk pemilik undangan
 */
dashboard.get("/invitations/:id/preview", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    "SELECT slug FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<{ slug: string }>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  // Render menggunakan handler yang sama dengan publik, dengan isPreview = true
  return handlePublicInvitation(c, inv.slug, true);
});

/**
 * POST /api/invitations
 * Membuat undangan baru berstatus 'draft'
 */
dashboard.post("/invitations", async (c) => {
  const user = c.get("user")!;
  const body = await c.req.json().catch(() => null);

  if (!body) {
    return c.json(
      { success: false, error: { message: "Data request tidak valid." } },
      400
    );
  }

  // Cek batas draft per akun (maksimal 5 draft)
  const draftCheck = await canCreateDraft(c.env.DB, user.id);
  if (!draftCheck.allowed) {
    return c.json(
      {
        success: false,
        error: {
          code: "DRAFT_LIMIT_REACHED",
          message: `Batas maksimal draft (${draftCheck.maxAllowed}) telah tercapai. Hapus atau publikasikan draft yang ada sebelum membuat baru.`,
        },
      },
      400
    );
  }

  const {
    template_id,
    title,
    event_type = "nikah",
    slug,
    event_date,
    event_time,
    location_name,
    location_map_url,
    love_story,
    settings_json = "{}",
  } = body as {
    template_id?: string;
    title?: string;
    event_type?: string;
    slug?: string;
    event_date?: string;
    event_time?: string;
    location_name?: string;
    location_map_url?: string;
    love_story?: string;
    settings_json?: string;
  };

  if (!title || title.trim().length < 2) {
    return c.json(
      { success: false, error: { message: "Judul undangan wajib diisi minimal 2 karakter." } },
      400
    );
  }

  if (!template_id) {
    return c.json(
      { success: false, error: { message: "Template undangan wajib dipilih." } },
      400
    );
  }

  // Cek validitas template
  const templateExists = await c.env.DB.prepare(
    "SELECT id FROM templates WHERE id = ? AND is_active = 1"
  )
    .bind(template_id)
    .first<{ id: string }>();

  if (!templateExists) {
    return c.json(
      { success: false, error: { message: "Template yang dipilih tidak valid atau tidak aktif." } },
      400
    );
  }

  // Validasi slug
  if (!slug) {
    return c.json(
      { success: false, error: { message: "Slug subdomain wajib diisi." } },
      400
    );
  }

  const slugValidation = await validateSlug(c.env.DB, slug);
  if (!slugValidation.valid) {
    return c.json(
      { success: false, error: { message: slugValidation.error } },
      400
    );
  }

  const invitationId = crypto.randomUUID();
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO invitations (
      id, user_id, template_id, slug, slug_changed_count, event_type,
      title, event_date, event_time, location_name, location_map_url,
      love_story, settings_json, plan, status, view_count, created_at
    ) VALUES (
      ?, ?, ?, ?, 0, ?,
      ?, ?, ?, ?, ?,
      ?, ?, 'free', 'draft', 0, ?
    )`
  )
    .bind(
      invitationId,
      user.id,
      template_id,
      slugValidation.normalizedSlug!,
      event_type,
      title.trim(),
      event_date || null,
      event_time || null,
      location_name || null,
      location_map_url || null,
      love_story || null,
      typeof settings_json === "string" ? settings_json : JSON.stringify(settings_json),
      now
    )
    .run();

  return c.json(
    {
      success: true,
      message: "Draft undangan berhasil dibuat.",
      data: {
        id: invitationId,
        slug: slugValidation.normalizedSlug,
        status: "draft",
        plan: "free",
      },
    },
    201
  );
});

/**
 * PUT /api/invitations/:id
 * Memperbarui isi undangan dan aturan pergantian slug
 */
dashboard.put("/invitations/:id", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);

  if (!body) {
    return c.json(
      { success: false, error: { message: "Data request tidak valid." } },
      400
    );
  }

  const existing = await c.env.DB.prepare(
    "SELECT * FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<Invitation>();

  if (!existing) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  const {
    title,
    event_date,
    event_time,
    location_name,
    location_map_url,
    love_story,
    settings_json,
    slug,
  } = body as Partial<Invitation>;

  let newSlug = existing.slug;
  let newSlugChangedCount = existing.slug_changed_count || 0;

  // Aturan Pergantian Slug
  if (slug && slug.toLowerCase().trim() !== existing.slug) {
    const slugValidation = await validateSlug(c.env.DB, slug, id);
    if (!slugValidation.valid) {
      return c.json(
        { success: false, error: { message: slugValidation.error } },
        400
      );
    }

    // Jika sudah pernah dipublish (bukan draft baru), batasi pergantian slug maksimal 1x
    if (existing.published_at !== null || existing.status !== "draft") {
      if (existing.slug_changed_count >= 1) {
        return c.json(
          {
            success: false,
            error: {
              code: "SLUG_CHANGE_LIMIT_REACHED",
              message:
                "Slug undangan yang sudah dipublikasikan hanya dapat diubah maksimal 1 kali.",
            },
          },
          400
        );
      }
      newSlugChangedCount = existing.slug_changed_count + 1;
    }

    newSlug = slugValidation.normalizedSlug!;
  }

  const updatedTitle = title !== undefined ? title.trim() : existing.title;
  const updatedDate = event_date !== undefined ? event_date : existing.event_date;
  const updatedTime = event_time !== undefined ? event_time : existing.event_time;
  const updatedLocName =
    location_name !== undefined ? location_name : existing.location_name;
  const updatedLocMap =
    location_map_url !== undefined ? location_map_url : existing.location_map_url;
  const updatedLoveStory =
    love_story !== undefined ? love_story : existing.love_story;
  const updatedSettings =
    settings_json !== undefined
      ? typeof settings_json === "string"
        ? settings_json
        : JSON.stringify(settings_json)
      : existing.settings_json;

  await c.env.DB.prepare(
    `UPDATE invitations
     SET title = ?, event_date = ?, event_time = ?, location_name = ?,
         location_map_url = ?, love_story = ?, settings_json = ?,
         slug = ?, slug_changed_count = ?
     WHERE id = ? AND user_id = ?`
  )
    .bind(
      updatedTitle,
      updatedDate,
      updatedTime,
      updatedLocName,
      updatedLocMap,
      updatedLoveStory,
      updatedSettings,
      newSlug,
      newSlugChangedCount,
      id,
      user.id
    )
    .run();

  await purgeInvitationCache(existing.slug);
  if (newSlug !== existing.slug) {
    await purgeInvitationCache(newSlug);
  }

  return c.json({
    success: true,
    message: "Data undangan berhasil diperbarui.",
    data: {
      id,
      slug: newSlug,
      slug_changed_count: newSlugChangedCount,
    },
  });
});

/**
 * POST /api/invitations/:id/publish
 * Mempublikasikan undangan (Free maks 1 aktif, wajib email terverifikasi)
 */
dashboard.post("/invitations/:id/publish", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  // Wajib verifikasi email sebelum publish sesuai PRD Section 6
  if (!user.email_verified_at) {
    return c.json(
      {
        success: false,
        error: {
          code: "EMAIL_UNVERIFIED",
          message: "Anda wajib memverifikasi alamat email sebelum mempublikasikan undangan.",
        },
      },
      403
    );
  }

  const inv = await c.env.DB.prepare(
    "SELECT * FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<Invitation>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  // Undangan expired tidak bisa dipublish ulang kecuali diperpanjang (PRD Section 4)
  if (inv.status === "expired") {
    return c.json(
      {
        success: false,
        error: {
          code: "INVITATION_EXPIRED",
          message:
            "Undangan yang telah kedaluwarsa tidak dapat dipublikasikan kembali secara langsung. Silakan lakukan perpanjangan masa aktif.",
        },
      },
      400
    );
  }

  // Jika paket free, cek kuota undangan free aktif (maks 1 per akun)
  if (inv.plan === "free") {
    const freeCheck = await canPublishFree(c.env.DB, user.id, id);
    if (!freeCheck.allowed) {
      return c.json(
        {
          success: false,
          error: {
            code: "FREE_PUBLISH_LIMIT",
            message:
              "Anda sudah memiliki 1 undangan gratis yang aktif. Silakan upgrade ke paket berbayar untuk mempublikasikan undangan lainnya.",
          },
        },
        400
      );
    }
  }

  const limits = await getPlanLimits(c.env.DB);
  const activeDays =
    inv.plan === "paid" ? limits.paid.active_days : limits.free.active_days;

  const now = new Date();
  const publishedAt = now.toISOString();
  const expiresAt = new Date(
    now.getTime() + activeDays * 24 * 3600 * 1000
  ).toISOString();

  await c.env.DB.prepare(
    `UPDATE invitations
     SET status = 'active', published_at = ?, expires_at = ?
     WHERE id = ? AND user_id = ?`
  )
    .bind(publishedAt, expiresAt, id, user.id)
    .run();

  await purgeInvitationCache(inv.slug);

  return c.json({
    success: true,
    message: "Undangan berhasil dipublikasikan.",
    data: {
      id,
      status: "active",
      plan: inv.plan,
      published_at: publishedAt,
      expires_at: expiresAt,
      public_url: `https://${inv.slug}.momently.web.id`,
    },
  });
});

/**
 * POST /api/invitations/:id/unpublish
 * Mengubah status undangan kembali menjadi 'draft'
 */
dashboard.post("/invitations/:id/unpublish", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    "SELECT id, slug FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<{ id: string; slug: string }>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  await c.env.DB.prepare(
    "UPDATE invitations SET status = 'draft' WHERE id = ? AND user_id = ?"
  )
    .bind(id, user.id)
    .run();

  await purgeInvitationCache(inv.slug);

  return c.json({
    success: true,
    message: "Undangan telah ditarik kembali menjadi draft.",
    data: { id, status: "draft" },
  });
});

/**
 * DELETE /api/invitations/:id
 * Soft delete undangan
 */
dashboard.delete("/invitations/:id", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");
  const now = new Date().toISOString();

  const res = await c.env.DB.prepare(
    "UPDATE invitations SET deleted_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(now, id, user.id)
    .run();

  if (res.meta.changes === 0) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  return c.json({
    success: true,
    message: "Undangan berhasil dihapus.",
  });
});

// ==========================================
// UPLOAD FOTO & MUSIK KE R2 BUCKET
// ==========================================

/**
 * POST /api/invitations/:id/photos
 * Upload foto galeri ke R2 bucket dengan limit paket
 */
dashboard.post("/invitations/:id/photos", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    "SELECT * FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<Invitation>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  // Cek batas foto sesuai paket
  const limits = await getPlanLimits(c.env.DB);
  const maxPhotos =
    inv.plan === "paid" ? limits.paid.max_photos : limits.free.max_photos;

  const currentCount = await c.env.DB.prepare(
    "SELECT COUNT(*) as count FROM gallery_photos WHERE invitation_id = ?"
  )
    .bind(id)
    .first<{ count: number }>();

  if ((currentCount?.count || 0) >= maxPhotos) {
    return c.json(
      {
        success: false,
        error: {
          code: "PHOTO_LIMIT_EXCEEDED",
          message: `Batas foto untuk paket ${inv.plan} adalah maksimal ${maxPhotos} foto. Silakan upgrade untuk menambah kuota.`,
        },
      },
      400
    );
  }

  const formData = await c.req.formData().catch(() => null);
  const file = formData?.get("photo") as File | null;

  if (!file) {
    return c.json(
      { success: false, error: { message: "File foto tidak ditemukan." } },
      400
    );
  }

  // Validasi tipe file
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
  if (!allowedTypes.includes(file.type)) {
    return c.json(
      {
        success: false,
        error: { message: "Format foto harus JPEG, PNG, atau WEBP." },
      },
      400
    );
  }

  // Validasi ukuran file (maksimal 5MB)
  if (file.size > 5 * 1024 * 1024) {
    return c.json(
      {
        success: false,
        error: { message: "Ukuran foto maksimal adalah 5MB." },
      },
      400
    );
  }

  const photoId = crypto.randomUUID();
  const ext = file.type.split("/")[1] || "webp";
  const r2Key = `invitations/${id}/photos/${photoId}.${ext}`;

  // Upload ke R2
  const arrayBuffer = await file.arrayBuffer();
  await c.env.BUCKET.put(r2Key, arrayBuffer, {
    httpMetadata: { contentType: file.type },
  });

  const photoUrl = `https://cdn.momently.web.id/${r2Key}`;
  const nextOrder = (currentCount?.count || 0) + 1;

  await c.env.DB.prepare(
    `INSERT INTO gallery_photos (id, invitation_id, photo_url, sort_order)
     VALUES (?, ?, ?, ?)`
  )
    .bind(photoId, id, photoUrl, nextOrder)
    .run();

  return c.json(
    {
      success: true,
      message: "Foto galeri berhasil diunggah.",
      data: {
        id: photoId,
        photo_url: photoUrl,
        sort_order: nextOrder,
      },
    },
    201
  );
});

/**
 * DELETE /api/invitations/:id/photos/:photoId
 * Menghapus foto galeri dari R2 dan database
 */
dashboard.delete("/invitations/:id/photos/:photoId", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");
  const photoId = c.req.param("photoId");

  const inv = await c.env.DB.prepare(
    "SELECT id FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<{ id: string }>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  const photo = await c.env.DB.prepare(
    "SELECT photo_url FROM gallery_photos WHERE id = ? AND invitation_id = ?"
  )
    .bind(photoId, id)
    .first<{ photo_url: string }>();

  if (!photo) {
    return c.json(
      { success: false, error: { message: "Foto tidak ditemukan." } },
      404
    );
  }

  // Hapus dari R2 jika url mengandung cdn.momently.web.id
  try {
    const key = photo.photo_url.replace("https://cdn.momently.web.id/", "");
    await c.env.BUCKET.delete(key);
  } catch (err) {
    console.error("Gagal menghapus file dari R2:", err);
  }

  await c.env.DB.prepare(
    "DELETE FROM gallery_photos WHERE id = ? AND invitation_id = ?"
  )
    .bind(photoId, id)
    .run();

  return c.json({
    success: true,
    message: "Foto berhasil dihapus.",
  });
});

/**
 * POST /api/invitations/:id/music
 * Upload musik latar (hanya untuk paket paid)
 */
dashboard.post("/invitations/:id/music", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    "SELECT * FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<Invitation>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  // Musik hanya untuk paket paid sesuai PRD Section 4
  if (inv.plan !== "paid") {
    return c.json(
      {
        success: false,
        error: {
          code: "FEATURE_LOCKED",
          message: "Fitur musik latar hanya tersedia untuk paket berbayar (Paid).",
        },
      },
      403
    );
  }

  const formData = await c.req.formData().catch(() => null);
  const file = formData?.get("music") as File | null;

  if (!file) {
    return c.json(
      { success: false, error: { message: "File musik tidak ditemukan." } },
      400
    );
  }

  const allowedTypes = ["audio/mpeg", "audio/mp3", "audio/wav", "audio/ogg"];
  if (!allowedTypes.includes(file.type)) {
    return c.json(
      {
        success: false,
        error: { message: "Format musik harus MP3 atau WAV." },
      },
      400
    );
  }

  // Ukuran musik maksimal 10MB
  if (file.size > 10 * 1024 * 1024) {
    return c.json(
      { success: false, error: { message: "Ukuran file musik maksimal adalah 10MB." } },
      400
    );
  }

  const musicId = crypto.randomUUID();
  const r2Key = `invitations/${id}/music/${musicId}.mp3`;

  const arrayBuffer = await file.arrayBuffer();
  await c.env.BUCKET.put(r2Key, arrayBuffer, {
    httpMetadata: { contentType: file.type },
  });

  const musicUrl = `https://cdn.momently.web.id/${r2Key}`;

  await c.env.DB.prepare(
    "UPDATE invitations SET music_url = ? WHERE id = ? AND user_id = ?"
  )
    .bind(musicUrl, id, user.id)
    .run();

  return c.json({
    success: true,
    message: "Musik latar berhasil diunggah.",
    data: { music_url: musicUrl },
  });
});

// ==========================================
// GIFT ACCOUNTS (AMPLOP DIGITAL) — PAID ONLY
// ==========================================

/**
 * POST /api/invitations/:id/gifts
 * Menambahkan nomor rekening atau QRIS (Hanya Paket Paid)
 */
const handleAddGift = async (c: Context<AppContext>) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    "SELECT plan FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<{ plan: string }>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  if (inv.plan !== "paid") {
    return c.json(
      {
        success: false,
        error: {
          code: "FEATURE_LOCKED",
          message: "Fitur amplop digital hanya tersedia untuk paket berbayar (Paid).",
        },
      },
      403
    );
  }

  const body = await c.req.json().catch(() => null);
  const { bank_name, account_number, account_holder, qris_url } = body || {};

  const giftId = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO gift_accounts (id, invitation_id, bank_name, account_number, account_holder, qris_url)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(
      giftId,
      id,
      bank_name || null,
      account_number || null,
      account_holder || null,
      qris_url || null
    )
    .run();

  return c.json(
    {
      success: true,
      message: "Akun amplop digital berhasil ditambahkan.",
      data: { id: giftId, bank_name, account_number, account_holder },
    },
    201
  );
};

dashboard.post("/invitations/:id/gifts", handleAddGift);
dashboard.post("/api/invitations/:id/gifts", handleAddGift);

/**
 * DELETE /api/invitations/:id/gifts/:giftId
 * Menghapus akun amplop digital
 */
dashboard.delete("/invitations/:id/gifts/:giftId", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");
  const giftId = c.req.param("giftId");

  const inv = await c.env.DB.prepare(
    "SELECT id FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<{ id: string }>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  await c.env.DB.prepare(
    "DELETE FROM gift_accounts WHERE id = ? AND invitation_id = ?"
  )
    .bind(giftId, id)
    .run();

  return c.json({
    success: true,
    message: "Akun amplop digital berhasil dihapus.",
  });
});

// ==========================================
// DAFTAR TAMU (GUESTS) & GENERATOR LINK ?TO=
// ==========================================

/**
 * GET /api/invitations/:id/guests
 * Mendapatkan daftar tamu undangan
 */
dashboard.get("/invitations/:id/guests", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    "SELECT slug FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<{ slug: string }>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  const rows = await c.env.DB.prepare(
    "SELECT * FROM guests WHERE invitation_id = ? ORDER BY created_at DESC"
  )
    .bind(id)
    .all<Guest>();

  const guests = (rows.results || []).map((g) => ({
    ...g,
    invitation_link: `https://${inv.slug}.momently.web.id?to=${encodeURIComponent(g.guest_name)}`,
  }));

  return c.json({
    success: true,
    data: guests,
  });
});

/**
 * POST /api/invitations/:id/guests
 * Menambahkan tamu dan menghasilkan tautan khusus ?to=Nama
 */
dashboard.post("/invitations/:id/guests", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    "SELECT slug FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<{ slug: string }>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  const body = await c.req.json().catch(() => null);
  const guestName = body?.guest_name?.trim();

  if (!guestName || guestName.length < 2) {
    return c.json(
      { success: false, error: { message: "Nama tamu wajib diisi minimal 2 karakter." } },
      400
    );
  }

  const guestId = crypto.randomUUID();
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    "INSERT INTO guests (id, invitation_id, guest_name, created_at) VALUES (?, ?, ?, ?)"
  )
    .bind(guestId, id, guestName, now)
    .run();

  const invitationLink = `https://${inv.slug}.momently.web.id?to=${encodeURIComponent(guestName)}`;

  return c.json(
    {
      success: true,
      message: "Tamu berhasil ditambahkan.",
      data: {
        id: guestId,
        guest_name: guestName,
        invitation_link: invitationLink,
      },
    },
    201
  );
});

// ==========================================
// EXPORT CSV & PERPANJANGAN (RENEWAL)
// ==========================================

/**
 * GET /api/invitations/:id/export-csv
 * Ekspor daftar ucapan & konfirmasi RSVP dalam format CSV (Hanya Paket Paid)
 */
dashboard.get("/invitations/:id/export-csv", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    "SELECT id, slug, plan FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<{ id: string; slug: string; plan: string }>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  // Enforce fitur terkunci: ekspor CSV hanya untuk paid
  if (inv.plan !== "paid") {
    return c.json(
      {
        success: false,
        error: {
          code: "FEATURE_LOCKED",
          message: "Fitur ekspor CSV hanya tersedia untuk paket berbayar (Paid).",
        },
      },
      403
    );
  }

  const rsvps = await c.env.DB.prepare(
    `SELECT guest_name, attendance, total_people, message, created_at
     FROM rsvps
     WHERE invitation_id = ?
     ORDER BY created_at DESC`
  )
    .bind(id)
    .all<{
      guest_name: string;
      attendance: string;
      total_people: number;
      message: string | null;
      created_at: string;
    }>();

  const headers = ["Nama Tamu", "Kehadiran", "Jumlah Orang", "Pesan / Ucapan", "Waktu Konfirmasi"];
  const rows = (rsvps.results || []).map((r) => [
    `"${(r.guest_name || "").replace(/"/g, '""')}"`,
    `"${(r.attendance || "").replace(/"/g, '""')}"`,
    r.total_people || 1,
    `"${(r.message || "").replace(/"/g, '""')}"`,
    `"${(r.created_at || "").replace(/"/g, '""')}"`,
  ]);

  const csvContent = [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");

  return new Response(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rsvps-${inv.slug}.csv"`,
    },
  });
});

/**
 * GET /api/invitations/:id/stats
 * Mengambil ringkasan statistik view dan konfirmasi kehadiran
 */
dashboard.get("/invitations/:id/stats", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    "SELECT id, slug, title, view_count, plan, status FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<Invitation>();

  if (!inv) {
    return c.json({ success: false, error: { message: "Undangan tidak ditemukan." } }, 404);
  }

  // 1. Hitung total RSVP dan breakdown kehadiran
  const rsvpCounts = await c.env.DB.prepare(
    `SELECT 
       COUNT(*) as total_rsvps,
       SUM(CASE WHEN attendance = 'hadir' THEN total_people ELSE 0 END) as total_pax,
       SUM(CASE WHEN attendance = 'hadir' THEN 1 ELSE 0 END) as hadir,
       SUM(CASE WHEN attendance = 'tidak_hadir' THEN 1 ELSE 0 END) as tidak_hadir,
       SUM(CASE WHEN attendance = 'ragu' THEN 1 ELSE 0 END) as ragu
     FROM rsvps WHERE invitation_id = ?`
  )
    .bind(id)
    .first<{
      total_rsvps: number;
      total_pax: number | null;
      hadir: number;
      tidak_hadir: number;
      ragu: number;
    }>();

  // 2. Ambil riwayat view harian
  const dailyViews = await c.env.DB.prepare(
    "SELECT view_date, count FROM invitation_views WHERE invitation_id = ? ORDER BY view_date DESC LIMIT 30"
  )
    .bind(id)
    .all<{ view_date: string; count: number }>();

  return c.json({
    success: true,
    data: {
      invitation_id: inv.id,
      slug: inv.slug,
      view_count: inv.view_count || 0,
      total_rsvps: rsvpCounts?.total_rsvps || 0,
      total_pax: rsvpCounts?.total_pax || 0,
      attendance: {
        hadir: rsvpCounts?.hadir || 0,
        tidak_hadir: rsvpCounts?.tidak_hadir || 0,
        ragu: rsvpCounts?.ragu || 0,
      },
      daily_views: dailyViews.results || [],
    },
  });
});

/**
 * GET /api/invitations/:id/rsvps atau GET /dashboard/invitations/:id/rsvps
 * Mengambil daftar konfirmasi kehadiran (JSON untuk API, HTML UI untuk Dashboard)
 */
dashboard.get("/invitations/:id/rsvps", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    "SELECT * FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<Invitation>();

  if (!inv) {
    if (c.req.header("accept")?.includes("text/html") || c.req.path.startsWith("/dashboard")) {
      return c.text("Undangan tidak ditemukan", 404);
    }
    return c.json({ success: false, error: { message: "Undangan tidak ditemukan." } }, 404);
  }

  const rsvps = await c.env.DB.prepare(
    "SELECT * FROM rsvps WHERE invitation_id = ? ORDER BY created_at DESC"
  )
    .bind(id)
    .all<RSVP>();

  // Jika diakses dari browser / dashboard UI, render halaman HTML
  if (c.req.header("accept")?.includes("text/html") || c.req.path.startsWith("/dashboard")) {
    const rsvpCounts = await c.env.DB.prepare(
      `SELECT 
         COUNT(*) as total_rsvps,
         SUM(CASE WHEN attendance = 'hadir' THEN total_people ELSE 0 END) as total_pax,
         SUM(CASE WHEN attendance = 'hadir' THEN 1 ELSE 0 END) as hadir,
         SUM(CASE WHEN attendance = 'tidak_hadir' THEN 1 ELSE 0 END) as tidak_hadir,
         SUM(CASE WHEN attendance = 'ragu' THEN 1 ELSE 0 END) as ragu
       FROM rsvps WHERE invitation_id = ?`
    )
      .bind(id)
      .first<{
        total_rsvps: number;
        total_pax: number | null;
        hadir: number;
        tidak_hadir: number;
        ragu: number;
      }>();

    const dailyViews = await c.env.DB.prepare(
      "SELECT view_date, count FROM invitation_views WHERE invitation_id = ? ORDER BY view_date DESC LIMIT 30"
    )
      .bind(id)
      .all<{ view_date: string; count: number }>();

    const stats = {
      view_count: inv.view_count || 0,
      total_rsvps: rsvpCounts?.total_rsvps || 0,
      total_pax: rsvpCounts?.total_pax || 0,
      hadir: rsvpCounts?.hadir || 0,
      tidak_hadir: rsvpCounts?.tidak_hadir || 0,
      ragu: rsvpCounts?.ragu || 0,
      daily_views: dailyViews.results || [],
    };

    return c.html(
      renderRSVPManagementPage(
        inv,
        stats,
        rsvps.results || [],
        c.get("lang"),
        c.get("t")
      )
    );
  }

  return c.json({
    success: true,
    data: rsvps.results || [],
  });
});

/**
 * POST /api/invitations/:id/rsvps/:rsvpId/hide
 * Moderasi pesan buku tamu: sembunyikan atau tampilkan kembali ke publik
 */
dashboard.post("/invitations/:id/rsvps/:rsvpId/hide", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");
  const rsvpId = c.req.param("rsvpId");

  const inv = await c.env.DB.prepare(
    "SELECT id, slug FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<Invitation>();

  if (!inv) {
    return c.json({ success: false, error: { message: "Undangan tidak ditemukan." } }, 404);
  }

  const body = await c.req.json().catch(() => ({}));
  const isHidden = body.is_hidden ? 1 : 0;

  await c.env.DB.prepare(
    "UPDATE rsvps SET is_hidden = ? WHERE id = ? AND invitation_id = ?"
  )
    .bind(isHidden, rsvpId, id)
    .run();

  // Purge cache agar ucapan yang disembunyikan langsung hilang di halaman publik
  if (inv.slug) {
    await purgeInvitationCache(inv.slug);
  }

  return c.json({
    success: true,
    message: isHidden
      ? "Pesan doa restu berhasil disembunyikan dari halaman publik."
      : "Pesan doa restu berhasil ditampilkan kembali di halaman publik.",
    data: { rsvpId, is_hidden: isHidden },
  });
});

/**
 * DELETE /api/invitations/:id/rsvps/:rsvpId
 * Menghapus permanen data konfirmasi kehadiran dan pesan buku tamu
 */
dashboard.delete("/invitations/:id/rsvps/:rsvpId", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");
  const rsvpId = c.req.param("rsvpId");

  const inv = await c.env.DB.prepare(
    "SELECT id, slug FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<Invitation>();

  if (!inv) {
    return c.json({ success: false, error: { message: "Undangan tidak ditemukan." } }, 404);
  }

  await c.env.DB.prepare(
    "DELETE FROM rsvps WHERE id = ? AND invitation_id = ?"
  )
    .bind(rsvpId, id)
    .run();

  if (inv.slug) {
    await purgeInvitationCache(inv.slug);
  }

  return c.json({
    success: true,
    message: "Konfirmasi kehadiran berhasil dihapus.",
  });
});

/**
 * POST /api/invitations/:id/renew
 * Memperpanjang masa aktif undangan yang expired atau active (transaksi 'perpanjang')
 */
dashboard.post("/invitations/:id/renew", async (c) => {
  const user = c.get("user")!;
  const id = c.req.param("id");

  const inv = await c.env.DB.prepare(
    "SELECT * FROM invitations WHERE id = ? AND user_id = ? AND deleted_at IS NULL"
  )
    .bind(id, user.id)
    .first<Invitation>();

  if (!inv) {
    return c.json(
      { success: false, error: { message: "Undangan tidak ditemukan." } },
      404
    );
  }

  const limits = await getPlanLimits(c.env.DB);
  const activeDays = limits.paid.active_days || 365;

  const now = new Date();
  const currentExpiry = inv.expires_at ? new Date(inv.expires_at) : null;

  // Jika masih aktif dan belum lewat, perpanjang dari tanggal expires_at lama
  // Jika sudah expired / lewat, hitung ulang dari waktu pembayaran (now)
  let baseTime = now.getTime();
  if (currentExpiry && currentExpiry.getTime() > now.getTime() && inv.status === "active") {
    baseTime = currentExpiry.getTime();
  }

  const newExpiresAt = new Date(baseTime + activeDays * 24 * 3600 * 1000).toISOString();

  // Ambil data harga upgrade/perpanjang dari settings
  const pricing = await getSetting<{ upgrade_price?: number }>(c.env.DB, "pricing");
  const amount = pricing?.upgrade_price || 99000;

  const transactionId = crypto.randomUUID();
  const nowIso = now.toISOString();

  // Simpan record transaksi perpanjangan
  await c.env.DB.prepare(
    `INSERT INTO transactions (id, user_id, invitation_id, type, amount, provider, provider_ref, status, paid_at, created_at)
     VALUES (?, ?, ?, 'perpanjang', ?, 'manual', ?, 'success', ?, ?)`
  )
    .bind(
      transactionId,
      user.id,
      id,
      amount,
      `renew_${Date.now()}`,
      nowIso,
      nowIso
    )
    .run();

  // Update status undangan menjadi active, plan paid, dan expires_at baru
  await c.env.DB.prepare(
    `UPDATE invitations
     SET status = 'active', plan = 'paid', expires_at = ?
     WHERE id = ? AND user_id = ?`
  )
    .bind(newExpiresAt, id, user.id)
    .run();

  await purgeInvitationCache(inv.slug);

  return c.json({
    success: true,
    message: "Masa aktif undangan berhasil diperpanjang.",
    data: {
      id,
      slug: inv.slug,
      status: "active",
      plan: "paid",
      expires_at: newExpiresAt,
      transaction_id: transactionId,
    },
  });
});

export default dashboard;
