import { Hono } from "hono";
import type { Client, InStatement } from "@libsql/client";
import {
  getInvitationBundleById,
  getInvitationBundleBySlug,
} from "../db/client";
import {
  createSession,
  extractSessionToken,
  getUserBySessionToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from "./auth";
import {
  normalizeSlug,
  sanitizeGuestAvatar,
  sanitizePresets,
  sanitizeSafeUrl,
  stripHtmlTags,
  validateSlug,
} from "./slug";
import type { UserRecord } from "../types";

function buildSessionCookie(token: string, reqUrl: string, maxAge = 1209600): string {
  let parts = `momently_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
  try {
    const u = new URL(reqUrl);
    if (u.protocol === "https:") {
      parts += "; Secure";
    }
    if (u.hostname === "momently.web.id" || u.hostname.endsWith(".momently.web.id")) {
      parts += "; Domain=.momently.web.id";
    }
  } catch {
    // ignore URL parse errors in test requests
  }
  return parts;
}

async function saveInvitationChildren(
  db: Client,
  invitationId: string,
  body: Record<string, unknown>,
  defaultDate: string,
  seedDefaultEventIfOmitted: boolean
): Promise<void> {
  const stmts: InStatement[] = [];
  const now = new Date().toISOString();

  if (Array.isArray(body.events)) {
    stmts.push({
      sql: "DELETE FROM events WHERE invitation_id = ?",
      args: [invitationId],
    });
    body.events.forEach((raw, i) => {
      if (!raw || typeof raw !== "object") return;
      const e = raw as Record<string, unknown>;
      stmts.push({
        sql: `INSERT INTO events (id, invitation_id, title, event_date, start_time, end_time, venue_name, address, map_url, sort_order)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          invitationId,
          stripHtmlTags(e.title !== undefined ? e.title : "Acara", 100),
          stripHtmlTags(e.event_date || e.date || defaultDate, 40),
          stripHtmlTags(e.start_time !== undefined ? e.start_time : "09:00 WIB", 40),
          stripHtmlTags(e.end_time !== undefined ? e.end_time : "11:00 WIB", 40),
          stripHtmlTags(e.venue_name !== undefined ? e.venue_name : "Lokasi Acara", 140),
          stripHtmlTags(e.address || e.venue_address || "", 240),
          sanitizeSafeUrl(e.map_url, 300),
          i,
        ],
      });
    });
  } else if (seedDefaultEventIfOmitted) {
    stmts.push({
      sql: `INSERT INTO events (id, invitation_id, title, event_date, start_time, end_time, venue_name, address, map_url, sort_order)
            VALUES (?, ?, 'Akad / Pemberkatan', ?, '09:00 WIB', '11:00 WIB', 'Venue Utama', 'Indonesia', 'https://maps.google.com', 0)`,
      args: [crypto.randomUUID(), invitationId, defaultDate],
    });
  }

  if (Array.isArray(body.love_stories)) {
    stmts.push({
      sql: "DELETE FROM love_stories WHERE invitation_id = ?",
      args: [invitationId],
    });
    body.love_stories.forEach((raw, i) => {
      if (!raw || typeof raw !== "object") return;
      const s = raw as Record<string, unknown>;
      stmts.push({
        sql: `INSERT INTO love_stories (id, invitation_id, period, title, story, sort_order)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          invitationId,
          stripHtmlTags(s.period || s.year || "2025", 60),
          stripHtmlTags(s.title || "Momen Spesial", 120),
          stripHtmlTags(s.story || s.description || "", 500),
          i,
        ],
      });
    });
  }

  if (Array.isArray(body.gallery_photos)) {
    stmts.push({
      sql: "DELETE FROM gallery_photos WHERE invitation_id = ?",
      args: [invitationId],
    });
    body.gallery_photos.forEach((raw, i) => {
      if (!raw || typeof raw !== "object") return;
      const p = raw as Record<string, unknown>;
      stmts.push({
        sql: `INSERT INTO gallery_photos (id, invitation_id, url, caption, sort_order)
              VALUES (?, ?, ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          invitationId,
          sanitizeSafeUrl(p.url, 300),
          stripHtmlTags(p.caption || "", 140),
          i,
        ],
      });
    });
  }

  if (Array.isArray(body.gift_accounts)) {
    stmts.push({
      sql: "DELETE FROM gift_accounts WHERE invitation_id = ?",
      args: [invitationId],
    });
    body.gift_accounts.forEach((raw, i) => {
      if (!raw || typeof raw !== "object") return;
      const g = raw as Record<string, unknown>;
      const qris = sanitizeSafeUrl(g.qris_url, 300);
      stmts.push({
        sql: `INSERT INTO gift_accounts (id, invitation_id, bank_name, account_number, account_holder, qris_url, shipping_address, sort_order)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          invitationId,
          stripHtmlTags(g.bank_name || "Bank", 60),
          stripHtmlTags(g.account_number || "", 60),
          stripHtmlTags(g.account_holder || "", 120),
          qris || null,
          g.shipping_address ? stripHtmlTags(g.shipping_address, 240) : null,
          i,
        ],
      });
    });
  }

  if (Array.isArray(body.guests)) {
    stmts.push({
      sql: "DELETE FROM guests WHERE invitation_id = ?",
      args: [invitationId],
    });
    body.guests.forEach((raw, i) => {
      if (!raw || typeof raw !== "object") return;
      const gst = raw as Record<string, unknown>;
      stmts.push({
        sql: `INSERT INTO guests (id, invitation_id, name, phone, group_name, guest_code, opened_at, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          invitationId,
          stripHtmlTags(gst.name || "Tamu", 120),
          stripHtmlTags(gst.phone || "", 30),
          stripHtmlTags(gst.group_name || "Umum", 60),
          stripHtmlTags(gst.guest_code || `VIP-${i + 1}`, 30),
          typeof gst.opened_at === "string" ? gst.opened_at : null,
          typeof gst.created_at === "string" ? gst.created_at : now,
        ],
      });
    });
  }

  if (stmts.length > 0) {
    await db.batch(stmts, "write");
  }
}

export function createApiApp(db: Client): Hono {
  const app = new Hono();
  const rsvpRateBuckets = new Map<string, number[]>();

  function checkRateLimit(key: string, maxRequests = 5, windowMs = 60_000): boolean {
    const now = Date.now();
    const prev = rsvpRateBuckets.get(key) || [];
    const active = prev.filter((t) => now - t < windowMs);
    if (active.length >= maxRequests) {
      rsvpRateBuckets.set(key, active);
      return false;
    }
    active.push(now);
    rsvpRateBuckets.set(key, active);
    return true;
  }

  async function getAuthUser(cookieHeader?: string | null): Promise<UserRecord | null> {
    const token = extractSessionToken(cookieHeader);
    if (!token) return null;
    return getUserBySessionToken(db, token);
  }

  // 1. Auth Endpoints
  app.post("/api/auth/register", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const email = String(body.email || "").toLowerCase().trim();
    const password = String(body.password || "");
    const name = stripHtmlTags(body.name, 80) || email.split("@")[0] || "Pengantin";

    if (!email.includes("@") || password.length < 6) {
      return c.json({ error: "Email valid dan password minimal 6 karakter wajib diisi." }, 400);
    }

    const existing = await db.execute({
      sql: "SELECT id FROM users WHERE email = ? LIMIT 1",
      args: [email],
    });
    if (existing.rows.length > 0) {
      return c.json({ error: "Email sudah terdaftar." }, 409);
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const pwHash = await hashPassword(password);
    await db.execute({
      sql: `INSERT INTO users (id, email, password_hash, name, role, created_at)
            VALUES (?, ?, ?, ?, 'user', ?)`,
      args: [userId, email, pwHash, name, now],
    });

    const token = await createSession(db, userId);
    c.header("Set-Cookie", buildSessionCookie(token, c.req.url));
    return c.json(
      { user: { id: userId, email, name, role: "user", created_at: now } },
      201
    );
  });

  app.post("/api/auth/login", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const email = String(body.email || "").toLowerCase().trim();
    const password = String(body.password || "");

    const res = await db.execute({
      sql: "SELECT * FROM users WHERE email = ? LIMIT 1",
      args: [email],
    });
    if (res.rows.length === 0) {
      return c.json({ error: "Email atau password salah." }, 401);
    }
    const row = res.rows[0] as unknown as UserRecord & { password_hash: string };
    const valid = await verifyPassword(password, row.password_hash);
    if (!valid) {
      return c.json({ error: "Email atau password salah." }, 401);
    }

    const token = await createSession(db, row.id);
    c.header("Set-Cookie", buildSessionCookie(token, c.req.url));
    return c.json({
      user: {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        created_at: row.created_at,
      },
    });
  });

  app.post("/api/auth/logout", async (c) => {
    const token = extractSessionToken(c.req.header("cookie"));
    if (token) {
      const hash = await sha256Hex(token);
      await db.execute({
        sql: "DELETE FROM sessions WHERE token_hash = ?",
        args: [hash],
      });
    }
    c.header("Set-Cookie", buildSessionCookie("", c.req.url, 0));
    return c.json({ ok: true });
  });

  app.get("/api/auth/me", async (c) => {
    const user = await getAuthUser(c.req.header("cookie"));
    return c.json({ user });
  });

  // 2. Dashboard Invitation Endpoints
  app.get("/api/invitations", async (c) => {
    const user = await getAuthUser(c.req.header("cookie"));
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const res = await db.execute({
      sql: "SELECT * FROM invitations WHERE user_id = ? ORDER BY updated_at DESC",
      args: [user.id],
    });
    return c.json({ invitations: res.rows });
  });

  app.post("/api/invitations", async (c) => {
    const user = await getAuthUser(c.req.header("cookie"));
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    const slug = normalizeSlug(String(body.slug || ""));
    const slugCheck = validateSlug(slug);
    if (!slugCheck.valid) {
      return c.json({ error: slugCheck.error }, 400);
    }

    const dup = await db.execute({
      sql: "SELECT id FROM invitations WHERE slug = ? LIMIT 1",
      args: [slug],
    });
    if (dup.rows.length > 0) {
      return c.json({ error: "Slug sudah dipakai undangan lain." }, 409);
    }

    const presets = sanitizePresets(body);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const status = body.status === "published" ? "published" : "draft";
    const weddingDate = stripHtmlTags(body.wedding_date || "2026-12-20", 40);
    const musicUrl = sanitizeSafeUrl(body.music_url, 300);
    const groomPhoto = sanitizeSafeUrl(body.groom_photo_url, 300);
    const bridePhoto = sanitizeSafeUrl(body.bride_photo_url, 300);
    const livestreamUrl = sanitizeSafeUrl(body.livestream_url, 300);

    await db.execute({
      sql: `INSERT INTO invitations (
        id, user_id, slug, status, venue_bg, attire_style, companion_pet, music_theme, music_url,
        groom_name, groom_nickname, groom_parents, groom_instagram, groom_photo_url,
        bride_name, bride_nickname, bride_parents, bride_instagram, bride_photo_url,
        wedding_date, opening_quote, dress_code, livestream_url, shuttle_info, wheelchair_accessible,
        views_count, published_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      args: [
        id,
        user.id,
        slug,
        status,
        presets.venue_bg,
        presets.attire_style,
        presets.companion_pet,
        presets.music_theme,
        musicUrl || null,
        stripHtmlTags(
          body.groom_name !== undefined ? body.groom_name : "Mempelai Pria",
          120
        ),
        stripHtmlTags(
          body.groom_nickname !== undefined ? body.groom_nickname : "Pria",
          60
        ),
        stripHtmlTags(body.groom_parents || "", 200),
        stripHtmlTags(body.groom_instagram || "", 80),
        groomPhoto || null,
        stripHtmlTags(
          body.bride_name !== undefined ? body.bride_name : "Mempelai Wanita",
          120
        ),
        stripHtmlTags(
          body.bride_nickname !== undefined ? body.bride_nickname : "Wanita",
          60
        ),
        stripHtmlTags(body.bride_parents || "", 200),
        stripHtmlTags(body.bride_instagram || "", 80),
        bridePhoto || null,
        weddingDate,
        stripHtmlTags(
          body.opening_quote !== undefined
            ? body.opening_quote
            : "Dengan memohon rahmat Tuhan Yang Maha Esa, kami mengundang Anda hadir di hari bahagia kami.",
          500
        ),
        stripHtmlTags(
          body.dress_code !== undefined ? body.dress_code : "Batik / Formal",
          160
        ),
        livestreamUrl,
        body.shuttle_info ? stripHtmlTags(body.shuttle_info, 240) : null,
        body.wheelchair_accessible === 0 ? 0 : 1,
        status === "published" ? now : null,
        now,
        now,
      ],
    });

    await saveInvitationChildren(db, id, body, weddingDate, true);

    const bundle = await getInvitationBundleById(db, id);
    return c.json(bundle, 201);
  });

  app.get("/api/invitations/:id", async (c) => {
    const user = await getAuthUser(c.req.header("cookie"));
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const bundle = await getInvitationBundleById(db, c.req.param("id"));
    if (!bundle) return c.json({ error: "Not found" }, 404);
    if (bundle.invitation.user_id !== user.id && user.role !== "admin") {
      return c.json({ error: "Forbidden" }, 403);
    }
    return c.json(bundle);
  });

  app.put("/api/invitations/:id", async (c) => {
    const user = await getAuthUser(c.req.header("cookie"));
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const id = c.req.param("id");
    const existing = await getInvitationBundleById(db, id);
    if (!existing) return c.json({ error: "Not found" }, 404);
    if (existing.invitation.user_id !== user.id && user.role !== "admin") {
      return c.json({ error: "Forbidden" }, 403);
    }

    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    const inv = existing.invitation;

    let nextSlug = inv.slug;
    if (body.slug && normalizeSlug(String(body.slug)) !== inv.slug) {
      const candidate = normalizeSlug(String(body.slug));
      const check = validateSlug(candidate);
      if (!check.valid) return c.json({ error: check.error }, 400);
      const dup = await db.execute({
        sql: "SELECT id FROM invitations WHERE slug = ? AND id != ? LIMIT 1",
        args: [candidate, id],
      });
      if (dup.rows.length > 0) {
        return c.json({ error: "Slug sudah dipakai." }, 409);
      }
      nextSlug = candidate;
    }

    const presets = sanitizePresets({
      venue_bg: (body.venue_bg as typeof inv.venue_bg) ?? inv.venue_bg,
      attire_style: (body.attire_style as typeof inv.attire_style) ?? inv.attire_style,
      companion_pet: (body.companion_pet as typeof inv.companion_pet) ?? inv.companion_pet,
      music_theme: (body.music_theme as typeof inv.music_theme) ?? inv.music_theme,
    });
    const now = new Date().toISOString();
    const nextStatus =
      body.status === "published" || body.status === "draft"
        ? body.status
        : inv.status;
    const weddingDate = stripHtmlTags(body.wedding_date ?? inv.wedding_date, 40);

    await db.execute({
      sql: `UPDATE invitations SET
        slug = ?, status = ?, venue_bg = ?, attire_style = ?, companion_pet = ?, music_theme = ?, music_url = ?,
        groom_name = ?, groom_nickname = ?, groom_parents = ?, groom_instagram = ?, groom_photo_url = ?,
        bride_name = ?, bride_nickname = ?, bride_parents = ?, bride_instagram = ?, bride_photo_url = ?,
        wedding_date = ?, opening_quote = ?, dress_code = ?, livestream_url = ?, shuttle_info = ?,
        wheelchair_accessible = ?, published_at = ?, updated_at = ?
        WHERE id = ?`,
      args: [
        nextSlug,
        nextStatus,
        presets.venue_bg,
        presets.attire_style,
        presets.companion_pet,
        presets.music_theme,
        body.music_url !== undefined
          ? sanitizeSafeUrl(body.music_url, 300) || null
          : inv.music_url,
        stripHtmlTags(body.groom_name ?? inv.groom_name, 120),
        stripHtmlTags(body.groom_nickname ?? inv.groom_nickname, 60),
        stripHtmlTags(body.groom_parents ?? inv.groom_parents, 200),
        stripHtmlTags(body.groom_instagram ?? inv.groom_instagram, 80),
        body.groom_photo_url !== undefined
          ? sanitizeSafeUrl(body.groom_photo_url, 300) || null
          : inv.groom_photo_url,
        stripHtmlTags(body.bride_name ?? inv.bride_name, 120),
        stripHtmlTags(body.bride_nickname ?? inv.bride_nickname, 60),
        stripHtmlTags(body.bride_parents ?? inv.bride_parents, 200),
        stripHtmlTags(body.bride_instagram ?? inv.bride_instagram, 80),
        body.bride_photo_url !== undefined
          ? sanitizeSafeUrl(body.bride_photo_url, 300) || null
          : inv.bride_photo_url,
        weddingDate,
        stripHtmlTags(body.opening_quote ?? inv.opening_quote, 500),
        stripHtmlTags(body.dress_code ?? inv.dress_code, 160),
        body.livestream_url !== undefined
          ? sanitizeSafeUrl(body.livestream_url, 300)
          : inv.livestream_url,
        body.shuttle_info !== undefined
          ? body.shuttle_info
            ? stripHtmlTags(body.shuttle_info, 240)
            : null
          : inv.shuttle_info,
        body.wheelchair_accessible !== undefined
          ? body.wheelchair_accessible
            ? 1
            : 0
          : inv.wheelchair_accessible,
        nextStatus === "published" ? inv.published_at || now : inv.published_at,
        now,
        id,
      ],
    });

    await saveInvitationChildren(db, id, body, weddingDate, false);

    const updated = await getInvitationBundleById(db, id);
    return c.json(updated);
  });

  app.post("/api/invitations/:id/publish", async (c) => {
    const user = await getAuthUser(c.req.header("cookie"));
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const id = c.req.param("id");
    const existing = await getInvitationBundleById(db, id);
    if (!existing) return c.json({ error: "Not found" }, 404);
    if (existing.invitation.user_id !== user.id && user.role !== "admin") {
      return c.json({ error: "Forbidden" }, 403);
    }

    const now = new Date().toISOString();
    await db.execute({
      sql: "UPDATE invitations SET status = 'published', published_at = COALESCE(published_at, ?), updated_at = ? WHERE id = ?",
      args: [now, now, id],
    });
    const updated = await getInvitationBundleById(db, id);
    return c.json(updated);
  });

  app.delete("/api/invitations/:id/rsvps/:rsvpId", async (c) => {
    const user = await getAuthUser(c.req.header("cookie"));
    if (!user) return c.json({ error: "Unauthorized" }, 401);

    const id = c.req.param("id");
    const existing = await getInvitationBundleById(db, id);
    if (!existing) return c.json({ error: "Not found" }, 404);
    if (existing.invitation.user_id !== user.id && user.role !== "admin") {
      return c.json({ error: "Forbidden" }, 403);
    }

    await db.execute({
      sql: "DELETE FROM rsvps WHERE id = ? AND invitation_id = ?",
      args: [c.req.param("rsvpId"), id],
    });
    return c.json({ ok: true });
  });

  // 3. Public Invitation & RSVP Endpoints
  app.get("/api/public/invitations/:slug", async (c) => {
    const slug = normalizeSlug(c.req.param("slug"));
    const isPreview = c.req.query("preview") === "1";

    if (isPreview) {
      const user = await getAuthUser(c.req.header("cookie"));
      if (user) {
        const draftBundle = await getInvitationBundleBySlug(db, slug, true);
        if (
          draftBundle &&
          (draftBundle.invitation.user_id === user.id || user.role === "admin")
        ) {
          return c.json(draftBundle);
        }
      }
    }

    const bundle = await getInvitationBundleBySlug(db, slug, false);
    if (!bundle) {
      return c.json({ error: "Undangan tidak ditemukan atau belum dipublikasikan." }, 404);
    }

    await db.execute({
      sql: "UPDATE invitations SET views_count = views_count + 1 WHERE id = ?",
      args: [bundle.invitation.id],
    });

    // Never expose private guests list (phone numbers / VIP codes) or owner user_id on public endpoint
    return c.json({
      ...bundle,
      invitation: {
        ...bundle.invitation,
        user_id: "",
      },
      guests: [],
    });
  });

  app.post("/api/public/invitations/:slug/rsvp", async (c) => {
    const slug = normalizeSlug(c.req.param("slug"));
    const clientIp =
      c.req.header("CF-Connecting-IP") ||
      c.req.header("X-Forwarded-For") ||
      "anon";
    if (!checkRateLimit(`rsvp:${slug}:${clientIp}`, 5, 60_000)) {
      return c.json(
        { error: "Terlalu banyak pengiriman RSVP. Silakan tunggu 1 menit." },
        429
      );
    }

    const bundle = await getInvitationBundleBySlug(db, slug, false);
    if (!bundle) {
      return c.json({ error: "Undangan tidak ditemukan." }, 404);
    }

    const body = await c.req.json().catch(() => ({}));
    const guest_name = stripHtmlTags(body.guest_name || "Tamu Kehormatan", 100);
    if (!guest_name) {
      return c.json({ error: "Nama tamu wajib diisi." }, 400);
    }

    const attendance =
      body.attendance === "tidak_hadir" || body.attendance === "ragu"
        ? body.attendance
        : "hadir";
    const pax = Math.max(1, Math.min(10, Number(body.pax) || 1));
    const message = stripHtmlTags(body.message || "", 400);
    const avatar_key = sanitizeGuestAvatar(body.avatar_key);
    const id = crypto.randomUUID();
    const created_at = new Date().toISOString();

    await db.execute({
      sql: `INSERT INTO rsvps (id, invitation_id, guest_name, attendance, pax, message, avatar_key, is_hidden, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      args: [
        id,
        bundle.invitation.id,
        guest_name,
        attendance,
        pax,
        message,
        avatar_key,
        created_at,
      ],
    });

    return c.json(
      {
        rsvp: {
          id,
          invitation_id: bundle.invitation.id,
          guest_name,
          attendance,
          pax,
          message,
          avatar_key,
          is_hidden: 0,
          created_at,
        },
      },
      201
    );
  });

  return app;
}
