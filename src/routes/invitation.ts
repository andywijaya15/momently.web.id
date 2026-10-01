import type { Context } from "hono";
import { html } from "hono/html";
import type { AppContext } from "../types";
import type {
  Invitation,
  Template,
  GalleryPhoto,
  GiftAccount,
  RSVP,
} from "../db/types";
import { verifyTurnstileToken } from "../lib/crypto";
import { getClientIp, checkRateLimit } from "../lib/security";
import { getPlanLimits } from "../lib/limits";
import { incrementInvitationView } from "../lib/views";
import {
  getCachedResponse,
  setCachedResponse,
  purgeInvitationCache,
} from "../lib/cache";

function renderStatusPage(
  title: string,
  message: string,
  statusCode: number,
  lang = "en",
  t: (k: string) => string = (k) => k
) {
  return html`<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} — ${t("common.brand")}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600&family=Plus+Jakarta+Sans:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --color-putty: #c4c3b6;
      --color-ink: #000000;
      --color-bone: #e7e5e4;
      --color-chalk: #ebebeb;
      --color-vellum: #dfdcd5;
      --color-graphite: #595855;
      --color-ash: #808080;
      --color-paper: #ffffff;
      --font-davinci: 'Playfair Display', Georgia, serif;
      --font-helvetica-now: 'Plus Jakarta Sans', system-ui, sans-serif;
      --radius-cards: 9px;
      --radius-links: 2px;
      --radius-buttons: 28.8px;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--color-putty);
      color: var(--color-ink);
      font-family: var(--font-helvetica-now);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      text-align: center;
    }
    .card {
      background: var(--color-bone);
      border-radius: var(--radius-cards);
      padding: 48px 32px;
      max-width: 520px;
      width: 100%;
      border: 1px solid var(--color-vellum);
    }
    .monogram {
      width: 36px;
      height: 36px;
      border: 1.5px solid var(--color-ink);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 24px;
      font-family: var(--font-davinci);
      font-size: 18px;
      font-weight: 500;
    }
    h1 {
      font-family: var(--font-davinci);
      font-size: 28px;
      letter-spacing: -0.47px;
      margin-bottom: 16px;
      font-weight: 500;
    }
    p {
      color: var(--color-graphite);
      font-size: 15px;
      line-height: 1.6;
      margin-bottom: 32px;
    }
    .btn {
      display: inline-block;
      background: var(--color-ink);
      color: var(--color-paper);
      padding: 9px 20px;
      border-radius: var(--radius-buttons);
      text-decoration: none;
      font-size: 13px;
      font-weight: 400;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="monogram">M</div>
    <h1>${title}</h1>
    <p>${message}</p>
    <a href="https://momently.web.id" class="btn">${t("common.back_home")}</a>
  </div>
</body>
</html>`;
}

/**
 * Handler utama untuk menampilkan halaman undangan publik berdasarkan slug
 */
export async function handlePublicInvitation(
  c: Context<AppContext>,
  slug: string,
  isPreview = false
) {
  const normalizedSlug = slug.toLowerCase().trim();

  // Handle submit RSVP via POST
  if (c.req.method === "POST" && c.req.path.endsWith("/rsvp")) {
    return handleRsvpSubmit(c, normalizedSlug);
  }

  // Cek Cloudflare Cache API jika bukan preview dan request GET
  if (!isPreview && c.req.method === "GET") {
    const cached = await getCachedResponse(c.req.raw, normalizedSlug);
    if (cached) {
      return cached;
    }
  }

  // Query data undangan dari D1
  const inv = await c.env.DB.prepare(
    `SELECT i.*, t.name as template_name, t.config_json as template_config, t.base_layout
     FROM invitations i
     LEFT JOIN templates t ON i.template_id = t.id
     WHERE i.slug = ? AND i.deleted_at IS NULL`
  )
    .bind(normalizedSlug)
    .first<
      Invitation & {
        template_name: string;
        template_config: string;
        base_layout: string;
      }
    >();

  const lang = c.get("lang") || "en";
  const t = c.get("t");

  // 1. Slug tidak ditemukan
  if (!inv) {
    if (c.req.header("accept")?.includes("application/json")) {
      return c.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: t("pub.not_found_title") },
        },
        404
      );
    }
    return c.html(
      renderStatusPage(
        t("pub.not_found_title"),
        t("pub.not_found_desc"),
        404,
        lang,
        t
      ),
      404
    );
  }

  // 2. Status: draft (belum dipublikasikan) - jika bukan mode preview
  if (inv.status === "draft" && !isPreview) {
    if (c.req.header("accept")?.includes("application/json")) {
      return c.json(
        {
          success: false,
          error: {
            code: "INVITATION_DRAFT",
            message: lang === "id" ? "Undangan belum dipublikasikan oleh pemilik acara." : "Invitation has not been published yet.",
          },
        },
        404
      );
    }
    return c.html(
      renderStatusPage(
        lang === "id" ? "Undangan Belum Dipublikasikan" : "Invitation Not Published",
        lang === "id"
          ? "Undangan ini masih dalam proses penyusunan dan belum dibuka untuk umum."
          : "This invitation is currently in draft and not yet available to the public.",
        404,
        lang,
        t
      ),
      404
    );
  }

  // 3. Status: expired (masa aktif berakhir)
  if (inv.status === "expired" && !isPreview) {
    if (c.req.header("accept")?.includes("application/json")) {
      return c.json(
        {
          success: false,
          error: {
            code: "INVITATION_EXPIRED",
            message: t("pub.expired_desc"),
          },
        },
        410
      );
    }
    return c.html(
      renderStatusPage(
        t("pub.expired_title"),
        t("pub.expired_desc"),
        410,
        lang,
        t
      ),
      410
    );
  }

  // 4. Status: suspended (dinonaktifkan)
  if (inv.status === "suspended" && !isPreview) {
    if (c.req.header("accept")?.includes("application/json")) {
      return c.json(
        {
          success: false,
          error: {
            code: "INVITATION_SUSPENDED",
            message: "Undangan dinonaktifkan oleh administrator.",
          },
        },
        403
      );
    }
    return c.html(
      renderStatusPage(
        "Undangan Dinonaktifkan",
        "Akses ke undangan ini telah dinonaktifkan karena pelanggaran kebijakan layanan.",
        403
      ),
      403
    );
  }

  // Catat counter view harian jika bukan preview
  if (!isPreview) {
    incrementInvitationView(c.env.DB, inv.id);
  }

  // Ambil galeri foto
  const photosRes = await c.env.DB.prepare(
    "SELECT * FROM gallery_photos WHERE invitation_id = ? ORDER BY sort_order ASC"
  )
    .bind(inv.id)
    .all<GalleryPhoto>();
  const photos = photosRes.results || [];

  // Ambil gift accounts jika paket paid
  let giftAccounts: GiftAccount[] = [];
  if (inv.plan === "paid") {
    const giftsRes = await c.env.DB.prepare(
      "SELECT * FROM gift_accounts WHERE invitation_id = ?"
    )
      .bind(inv.id)
      .all<GiftAccount>();
    giftAccounts = giftsRes.results || [];
  }

  // Ambil daftar ucapan (hanya yang tidak disembunyikan / is_hidden = 0)
  const rsvpRes = await c.env.DB.prepare(
    `SELECT guest_name, attendance, total_people, message, created_at
     FROM rsvps
     WHERE invitation_id = ? AND is_hidden = 0
     ORDER BY created_at DESC
     LIMIT 50`
  )
    .bind(inv.id)
    .all<RSVP>();
  const rsvps = rsvpRes.results || [];

  // Parse config JSON dari template & invitation settings
  let templateConfig: Record<string, unknown> = {};
  try {
    templateConfig = JSON.parse(inv.template_config || "{}");
  } catch {}

  let userSettings: Record<string, unknown> = {};
  try {
    userSettings = JSON.parse(inv.settings_json || "{}");
  } catch {}

  // CSS variables palet & font
  const defaultPalette = {
    primary: "#000000",
    background: "#c4c3b6",
    surface: "#e7e5e4",
    text: "#000000",
    muted: "#595855",
    accent: "#000000",
  };

  const palette = {
    ...defaultPalette,
    ...((templateConfig.palette as Record<string, string>) || {}),
    ...((userSettings.palette as Record<string, string>) || {}),
  };

  const defaultFonts = {
    heading: "'Playfair Display', Georgia, serif",
    body: "'Plus Jakarta Sans', system-ui, sans-serif",
  };

  const fonts = {
    ...defaultFonts,
    ...((templateConfig.fonts as Record<string, string>) || {}),
    ...((userSettings.fonts as Record<string, string>) || {}),
  };

  const guestTo = c.req.query("to")?.trim() || "";

  // Jika response berupa JSON diminta
  if (c.req.header("accept")?.includes("application/json")) {
    return c.json({
      success: true,
      data: {
        id: inv.id,
        slug: inv.slug,
        title: inv.title,
        status: inv.status,
        plan: inv.plan,
        event_date: inv.event_date,
        event_time: inv.event_time,
        location_name: inv.location_name,
        location_map_url: inv.location_map_url,
        love_story: inv.love_story,
        music_url: inv.plan === "paid" ? inv.music_url : null,
        guest_name: guestTo || null,
        photos,
        gift_accounts: giftAccounts,
        rsvps,
      },
    });
  }

  // Render HTML SSR
  const responseHtml = renderPublicInvitationHtml({
    inv,
    guestTo,
    palette,
    fonts,
    photos,
    giftAccounts,
    rsvps,
    isPreview,
    lang,
    t,
  });

  const res = c.html(responseHtml);
  const responseObj = res instanceof Promise ? await res : res;

  // Simpan ke Cache API jika bukan preview
  if (!isPreview) {
    setCachedResponse(c.req.raw, responseObj.clone(), normalizedSlug);
  }

  return responseObj;
}

/**
 * Handler pemrosesan form RSVP & Ucapan
 */
async function handleRsvpSubmit(c: Context<AppContext>, slug: string) {
  const t = c.get("t");
  const inv = await c.env.DB.prepare(
    "SELECT id, plan, status FROM invitations WHERE slug = ? AND deleted_at IS NULL"
  )
    .bind(slug)
    .first<{ id: string; plan: string; status: string }>();

  if (!inv || inv.status !== "active") {
    return c.json(
      {
        success: false,
        error: { message: "Undangan tidak aktif atau tidak ditemukan." },
      },
      400
    );
  }

  const body = await c.req.json().catch(() => null);
  if (!body) {
    return c.json(
      { success: false, error: { message: "Data request tidak valid." } },
      400
    );
  }

  const { guest_name, attendance, total_people = 1, message, turnstile_token } =
    body as {
      guest_name?: string;
      attendance?: string;
      total_people?: number;
      message?: string;
      turnstile_token?: string;
    };

  if (!guest_name || guest_name.trim().length < 2) {
    return c.json(
      { success: false, error: { message: "Nama tamu wajib diisi minimal 2 karakter." } },
      400
    );
  }

  const validAttendances = ["hadir", "tidak_hadir", "ragu"];
  if (!attendance || !validAttendances.includes(attendance)) {
    return c.json(
      {
        success: false,
        error: { message: "Status kehadiran harus hadir, tidak_hadir, atau ragu." },
      },
      400
    );
  }

  const clientIp = getClientIp(c);

  // Verifikasi Turnstile anti-bot
  const turnstileValid = await verifyTurnstileToken(
    turnstile_token,
    c.env.TURNSTILE_SECRET_KEY,
    clientIp
  );
  if (!turnstileValid) {
    return c.json(
      { success: false, error: { message: "Verifikasi anti-bot gagal. Silakan coba lagi." } },
      400
    );
  }

  // Rate limit per IP (maksimal 10 submit per jam per IP)
  const rateLimit = await checkRateLimit(
    c.env.DB,
    `rsvp:ip:${clientIp}`,
    10,
    3600
  );
  if (!rateLimit.allowed) {
    return c.json(
      {
        success: false,
        error: { message: "Batas pengiriman pesan telah tercapai. Silakan coba lagi nanti." },
      },
      429
    );
  }

  // Cek batas kuota RSVP untuk paket Free (maksimal 20 RSVP)
  if (inv.plan === "free") {
    const limits = await getPlanLimits(c.env.DB);
    const maxRsvps = limits.free.max_rsvps || 20;

    const countRes = await c.env.DB.prepare(
      "SELECT COUNT(*) as count FROM rsvps WHERE invitation_id = ?"
    )
      .bind(inv.id)
      .first<{ count: number }>();

    if ((countRes?.count || 0) >= maxRsvps) {
      return c.json(
        {
          success: false,
          error: {
            code: "RSVP_LIMIT_REACHED",
            message:
              "Batas kuota konfirmasi kehadiran untuk undangan gratis ini telah tercapai.",
          },
        },
        400
      );
    }
  }

  const rsvpId = crypto.randomUUID();
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO rsvps (id, invitation_id, guest_name, attendance, total_people, message, is_hidden, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  )
    .bind(
      rsvpId,
      inv.id,
      guest_name.trim(),
      attendance,
      Math.max(1, Number(total_people) || 1),
      message ? message.trim() : null,
      now
    )
    .run();

  // Bersihkan cache publik agar ucapan baru langsung muncul
  await purgeInvitationCache(slug);

  return c.json(
    {
      success: true,
      message: t("api.rsvp_saved"),
      data: {
        id: rsvpId,
        guest_name: guest_name.trim(),
        attendance,
      },
    },
    201
  );
}

/**
 * Template SSR Halaman Undangan Publik Lengkap
 */
function renderPublicInvitationHtml({
  inv,
  guestTo,
  palette,
  fonts,
  photos,
  giftAccounts,
  rsvps,
  isPreview,
  lang = "en",
  t = (k: string) => k,
}: {
  inv: Invitation;
  guestTo: string;
  palette: Record<string, string>;
  fonts: Record<string, string>;
  photos: GalleryPhoto[];
  giftAccounts: GiftAccount[];
  rsvps: RSVP[];
  isPreview: boolean;
  lang?: string;
  t?: (key: string, params?: Record<string, string | number>) => string;
}) {
  return html`<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${inv.title} — ${t("common.brand")}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --color-putty: #c4c3b6;
      --color-ink: #000000;
      --color-bone: #e7e5e4;
      --color-chalk: #ebebeb;
      --color-vellum: #dfdcd5;
      --color-graphite: #595855;
      --color-ash: #808080;
      --color-paper: #ffffff;

      --color-primary: ${palette.primary || "var(--color-ink)"};
      --color-background: ${palette.background || "var(--color-putty)"};
      --color-surface: ${palette.surface || "var(--color-bone)"};
      --color-text: ${palette.text || "var(--color-ink)"};
      --color-muted: ${palette.muted || "var(--color-graphite)"};
      --color-accent: ${palette.accent || "var(--color-ink)"};

      --font-davinci: 'Playfair Display', Georgia, serif;
      --font-helvetica-now: 'Plus Jakarta Sans', system-ui, sans-serif;
      --font-heading: ${fonts.heading || "var(--font-davinci)"};
      --font-body: ${fonts.body || "var(--font-helvetica-now)"};

      --radius-cards: 9px;
      --radius-links: 2px;
      --radius-buttons: 28.8px;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      background-color: var(--color-background);
      color: var(--color-text);
      font-family: var(--font-body);
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
    }
    .preview-bar {
      position: fixed;
      top: 0; left: 0; right: 0;
      background: var(--color-ink);
      color: var(--color-paper);
      text-align: center;
      padding: 8px 16px;
      font-size: 11px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 1px;
      z-index: 10000;
      border-bottom: 1px solid rgba(255,255,255,0.2);
    }
    /* Section Cover */
    .cover-section {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 40px 20px;
      text-align: center;
      background-color: var(--color-background);
    }
    .cover-card {
      background: var(--color-surface);
      border-radius: var(--radius-cards);
      padding: 64px 32px;
      max-width: 540px;
      width: 100%;
      border: 1px solid var(--color-vellum);
    }
    .monogram-mark {
      width: 36px;
      height: 36px;
      border: 1.5px solid var(--color-ink);
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 24px;
      font-family: var(--font-heading);
      font-size: 18px;
      font-weight: 500;
      color: var(--color-ink);
    }
    .eyebrow {
      font-size: 11px;
      letter-spacing: 2px;
      text-transform: uppercase;
      color: var(--color-muted);
      margin-bottom: 18px;
      font-weight: 500;
    }
    h1, h2, h3, h4 {
      font-family: var(--font-heading);
      font-weight: 500;
    }
    h1 {
      font-size: clamp(34px, 7vw, 54px);
      line-height: 1.05;
      letter-spacing: -0.47px;
      margin-bottom: 24px;
    }
    .guest-box {
      margin: 28px 0;
      padding: 20px 24px;
      background: rgba(255, 255, 255, 0.7);
      border-radius: var(--radius-cards);
      border: 1px solid var(--color-vellum);
    }
    .guest-box p {
      font-size: 11px;
      color: var(--color-muted);
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 1.5px;
    }
    .guest-box h2 {
      font-size: 22px;
      letter-spacing: -0.11px;
      color: var(--color-ink);
    }
    .btn-pill {
      display: inline-block;
      background: var(--color-ink);
      color: var(--color-paper);
      padding: 11px 28px;
      border-radius: var(--radius-buttons);
      text-decoration: none;
      font-size: 13px;
      font-weight: 500;
      border: none;
      cursor: pointer;
      transition: opacity 0.2s;
    }
    .btn-pill:hover { opacity: 0.85; }
    .btn-pill-outline {
      display: inline-block;
      background: transparent;
      color: var(--color-ink);
      border: 1px solid var(--color-ink);
      padding: 9px 22px;
      border-radius: var(--radius-buttons);
      text-decoration: none;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      transition: opacity 0.2s;
    }
    .btn-pill-outline:hover { opacity: 0.8; }

    /* Main Content Sections */
    .content-container {
      max-width: 680px;
      margin: 0 auto;
      padding: 48px 20px 80px;
    }
    .section-card {
      background: var(--color-surface);
      border-radius: var(--radius-cards);
      padding: 44px 32px;
      margin-bottom: 48px;
      text-align: center;
      border: 1px solid var(--color-vellum);
    }
    .section-dark {
      background: var(--color-ink);
      color: var(--color-paper);
      border: 1px solid rgba(255,255,255,0.15);
    }
    .section-title {
      font-size: 32px;
      letter-spacing: -0.215px;
      margin-bottom: 20px;
      font-weight: 500;
    }
    .section-dark .section-title {
      color: var(--color-paper);
    }

    /* Countdown Grid */
    .countdown-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin: 28px 0;
    }
    .countdown-box {
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: var(--radius-cards);
      padding: 18px 8px;
      background: transparent;
    }
    .countdown-number {
      font-family: var(--font-heading);
      font-size: 34px;
      font-weight: 500;
      line-height: 1;
      color: var(--color-paper);
    }
    .countdown-label {
      font-size: 10px;
      color: rgba(255, 255, 255, 0.6);
      margin-top: 6px;
      text-transform: uppercase;
      letter-spacing: 1.5px;
    }

    /* Gallery Grid */
    .gallery-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 16px;
      margin-top: 24px;
    }
    .gallery-item {
      border-radius: var(--radius-cards);
      overflow: hidden;
      aspect-ratio: 1 / 1;
      background: var(--color-ash);
      border: 1px solid var(--color-vellum);
    }
    .gallery-item img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    /* Gift Accounts */
    .gift-box {
      background: #ffffff;
      border-radius: var(--radius-cards);
      border: 1px solid var(--color-vellum);
      padding: 24px 20px;
      margin-bottom: 20px;
    }
    .account-num {
      font-family: monospace;
      font-size: 20px;
      font-weight: 600;
      letter-spacing: 1px;
      margin: 10px 0 6px;
    }
    .btn-copy {
      padding: 8px 20px;
      border-radius: var(--radius-buttons);
      border: 1px solid var(--color-ink);
      background: transparent;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      color: var(--color-ink);
      transition: opacity 0.2s;
    }
    .btn-copy:hover { opacity: 0.75; }

    /* RSVP Form */
    .rsvp-form {
      text-align: left;
      margin-top: 28px;
    }
    .form-group {
      margin-bottom: 18px;
    }
    .form-group label {
      display: block;
      font-size: 11px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: var(--color-muted);
      margin-bottom: 6px;
    }
    .form-group input, .form-group select, .form-group textarea {
      width: 100%;
      padding: 11px 14px;
      border-radius: var(--radius-cards);
      border: 1px solid var(--color-vellum);
      background: #ffffff;
      font-family: inherit;
      font-size: 14px;
      color: var(--color-ink);
      outline: none;
    }
    .form-group input:focus, .form-group select:focus, .form-group textarea:focus {
      border-color: var(--color-ink);
    }

    /* Message list */
    .rsvp-list {
      margin-top: 36px;
      text-align: left;
      max-height: 420px;
      overflow-y: auto;
      padding-right: 6px;
    }
    .rsvp-item {
      padding: 18px 20px;
      background: #ffffff;
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-cards);
      margin-bottom: 14px;
    }
    .rsvp-sender {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .rsvp-sender strong {
      font-size: 14px;
      color: var(--color-ink);
    }
    .rsvp-tag {
      font-size: 11px;
      padding: 3px 10px;
      border-radius: var(--radius-buttons);
      font-weight: 500;
      letter-spacing: 0.5px;
    }
    .tag-hadir { background: var(--color-ink); color: var(--color-paper); }
    .tag-tidak_hadir { background: var(--color-vellum); color: var(--color-graphite); }
    .tag-ragu { background: var(--color-chalk); color: var(--color-graphite); border: 1px solid var(--color-vellum); }

    /* Watermark Footer */
    .watermark {
      background: var(--color-chalk);
      border-top: 1px solid var(--color-vellum);
      text-align: center;
      padding: 28px 20px;
      font-size: 12px;
      color: var(--color-muted);
    }
    .watermark a {
      color: var(--color-ink);
      text-decoration: none;
      font-weight: 500;
      border-radius: var(--radius-links);
    }

    /* Floating audio button */
    .music-btn {
      position: fixed;
      bottom: 24px;
      right: 24px;
      width: 44px;
      height: 44px;
      border-radius: var(--radius-buttons);
      background: var(--color-ink);
      color: var(--color-paper);
      border: 1px solid var(--color-vellum);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      font-size: 16px;
    }
  </style>
</head>
<body>
  ${
    isPreview
      ? html`<div class="preview-bar">${lang === 'id' ? 'Mode Preview Draft — Hanya dapat dilihat oleh pemilik undangan' : 'Draft Preview Mode — Only visible to invitation owner'}</div>`
      : ""
  }

  <!-- Section 1: Cover -->
  <section class="cover-section" id="cover">
    <div class="cover-card">
      <div class="monogram-mark">M</div>
      <div class="eyebrow">${lang === 'id' ? 'Undangan Pernikahan' : 'Wedding Invitation'}</div>
      <h1>${inv.title}</h1>

      ${
        guestTo
          ? html`
        <div class="guest-box">
          <p>${t("pub.dear_guest")}</p>
          <h2>${guestTo}</h2>
        </div>
      `
          : ""
      }

      <p style="color: var(--color-muted); font-size: 14px; margin-bottom: 28px;">
        ${
          inv.event_date
            ? `${lang === 'id' ? 'Tanggal:' : 'Date:'} ${inv.event_date}`
            : (lang === 'id' ? 'Kami mengundang Anda untuk hadir di hari bahagia kami.' : 'We cordially invite you to celebrate our special day.')
        }
      </p>

      <a href="#acara" class="btn-pill" onclick="handleOpenInvitation()">${t("pub.open_invitation")}</a>
    </div>
  </section>

  <!-- Main Content -->
  <div class="content-container" id="acara">
    <!-- Section 2: Acara & Lokasi -->
    <section class="section-card">
      <h2 class="section-title">${t("pub.event_schedule")}</h2>
      <p style="font-size: 15px; color: var(--color-muted); margin-bottom: 20px;">Dengan penuh rasa syukur, kami mengundang kehadiran Bapak/Ibu/Saudara/i pada perayaan pernikahan kami:</p>
      
      <div style="margin: 24px 0;">
        <h3 style="font-size: 22px; margin-bottom: 6px; letter-spacing: -0.11px;">${inv.event_date || "Segera Diumumkan"}</h3>
        <p style="color: var(--color-muted); font-size: 14px;">${inv.event_time || "Pukul 10:00 WIB"}</p>
      </div>

      <div style="margin: 24px 0;">
        <h4 style="font-size: 16px; font-weight: 600; margin-bottom: 6px;">${t("pub.event_location")}</h4>
        <p style="color: var(--color-muted); font-size: 14px;">${inv.location_name || (lang === 'id' ? "Gedung Acara" : "Event Venue")}</p>
      </div>

      ${
        inv.location_map_url
          ? html`
        <a href="${inv.location_map_url}" target="_blank" rel="noopener noreferrer" class="btn-pill-outline" style="margin-top: 8px;">
          ${t("pub.open_maps")}
        </a>
      `
          : ""
      }
    </section>

    <!-- Section 3: Countdown Timer (Pitch-black room style) -->
    ${
      inv.event_date
        ? html`
      <section class="section-card section-dark">
        <h2 class="section-title">${t("pub.save_the_date")}</h2>
        <div class="countdown-grid" id="countdownGrid">
          <div class="countdown-box"><div class="countdown-number" id="cdDays">00</div><div class="countdown-label">${lang === 'id' ? 'Hari' : 'Days'}</div></div>
          <div class="countdown-box"><div class="countdown-number" id="cdHours">00</div><div class="countdown-label">${lang === 'id' ? 'Jam' : 'Hours'}</div></div>
          <div class="countdown-box"><div class="countdown-number" id="cdMinutes">00</div><div class="countdown-label">${lang === 'id' ? 'Menit' : 'Minutes'}</div></div>
          <div class="countdown-box"><div class="countdown-number" id="cdSeconds">00</div><div class="countdown-label">${lang === 'id' ? 'Detik' : 'Seconds'}</div></div>
        </div>
      </section>
    `
        : ""
    }

    <!-- Section 4: Love Story -->
    ${
      inv.love_story
        ? html`
      <section class="section-card">
        <h2 class="section-title">${lang === 'id' ? 'Kisah Kami' : 'Our Story'}</h2>
        <p style="font-size: 15px; color: var(--color-muted); white-space: pre-line; line-height: 1.8; text-align: left;">
          ${inv.love_story}
        </p>
      </section>
    `
        : ""
    }

    <!-- Section 5: Galeri Foto -->
    ${
      photos.length > 0
        ? html`
      <section class="section-card">
        <h2 class="section-title">${t("pub.gallery_title")}</h2>
        <div class="gallery-grid">
          ${photos.map(
            (p) => html`
            <div class="gallery-item">
              <img src="${p.photo_url}" alt="Momen Pernikahan" loading="lazy" />
            </div>
          `
          )}
        </div>
      </section>
    `
        : ""
    }

    <!-- Section 6: Amplop Digital (Hanya Paket Paid) -->
    ${
      inv.plan === "paid" && giftAccounts.length > 0
        ? html`
      <section class="section-card">
        <h2 class="section-title">${t("pub.gift_title")}</h2>
        <p style="font-size: 14px; color: var(--color-muted); margin-bottom: 28px; line-height: 1.6;">${t("pub.gift_desc")}</p>
        
        ${giftAccounts.map(
          (g) => html`
          <div class="gift-box">
            <h4 style="font-size: 16px; font-weight: 600;">${g.bank_name || "Bank Transfer"}</h4>
            <div class="account-num">${g.account_number || "-"}</div>
            <p style="font-size: 13px; color: var(--color-muted); margin-bottom: 14px;">a.n ${g.account_holder || "-"}</p>
            ${
              g.account_number
                ? html`<button class="btn-copy" onclick="copyAccount('${g.account_number}')">${t("pub.gift_copy")}</button>`
                : ""
            }
            ${
              g.qris_url
                ? html`<div style="margin-top: 16px;"><img src="${g.qris_url}" alt="QRIS" style="max-width: 200px; border-radius: var(--radius-cards); border: 1px solid var(--color-vellum);" /></div>`
                : ""
            }
          </div>
        `
        )}
      </section>
    `
        : ""
    }

    <!-- Section 7: RSVP & Ucapan -->
    <section class="section-card">
      <h2 class="section-title">${t("pub.rsvp_title")}</h2>
      <p style="font-size: 14px; color: var(--color-muted); margin-bottom: 24px;">${t("pub.rsvp_desc")}</p>

      <form class="rsvp-form" id="rsvpForm" onsubmit="submitRsvp(event)">
        <div class="form-group">
          <label>${t("pub.rsvp_name_label")}</label>
          <input type="text" id="rsvpName" required value="${guestTo || ""}" placeholder="${t("pub.rsvp_name_label")}" />
        </div>
        <div class="form-group">
          <label>${t("pub.rsvp_attendance_label")}</label>
          <select id="rsvpAttendance" required>
            <option value="hadir">${t("pub.rsvp_yes")}</option>
            <option value="tidak_hadir">${t("pub.rsvp_no")}</option>
            <option value="ragu">${lang === 'id' ? 'Masih Ragu' : 'Undecided'}</option>
          </select>
        </div>
        <div class="form-group">
          <label>${t("pub.rsvp_pax_label")}</label>
          <input type="number" id="rsvpPeople" min="1" max="10" value="1" required />
        </div>
        <div class="form-group">
          <label>${t("pub.wishes_title")}</label>
          <textarea id="rsvpMessage" rows="3" placeholder="${t("pub.wishes_placeholder")}"></textarea>
        </div>
        <div id="rsvpStatus" style="font-size: 13px; margin-bottom: 14px;"></div>
        <button type="submit" class="btn-pill" id="rsvpBtn" style="width: 100%; padding: 13px 24px;">${t("pub.rsvp_submit")}</button>
      </form>

      <!-- Daftar Ucapan -->
      <div class="rsvp-list">
        ${
          rsvps.length === 0
            ? html`<p style="text-align: center; color: var(--color-muted); font-size: 13px; padding: 20px 0;">Belum ada ucapan. Jadilah yang pertama memberikan ucapan!</p>`
            : rsvps.map((r) => {
                const tagClass = `tag-${r.attendance}`;
                const label =
                  r.attendance === "hadir"
                    ? "Hadir"
                    : r.attendance === "tidak_hadir"
                    ? "Tidak Hadir"
                    : "Ragu";

                return html`
              <div class="rsvp-item">
                <div class="rsvp-sender">
                  <strong>${r.guest_name}</strong>
                  <span class="rsvp-tag ${tagClass}">${label}</span>
                </div>
                ${
                  r.message
                    ? html`<p style="font-size: 13px; color: var(--color-muted); margin-top: 6px; line-height: 1.5;">${r.message}</p>`
                    : ""
                }
              </div>
            `;
              })
        }
      </div>
    </section>
  </div>

  <!-- Audio Player (Paid) -->
  ${
    inv.plan === "paid" && inv.music_url
      ? html`
    <audio id="bgMusic" loop src="${inv.music_url}"></audio>
    <button class="music-btn" id="musicToggle" onclick="toggleMusic()" aria-label="Toggle Musik">
      ♫
    </button>
  `
      : ""
  }

  <!-- Watermark untuk paket Free -->
  ${
    inv.plan === "free"
      ? html`
    <footer class="watermark">
      ${t("pub.created_with")} <a href="https://momently.web.id" target="_blank">${t("common.brand")}</a> — ${t("common.tagline")}
    </footer>
  `
      : ""
  }

  <script>
    function handleOpenInvitation() {
      const audio = document.getElementById('bgMusic');
      if (audio) {
        audio.play().catch(e => console.log('Audio autoplay prevented:', e));
      }
    }

    function toggleMusic() {
      const audio = document.getElementById('bgMusic');
      const btn = document.getElementById('musicToggle');
      if (!audio) return;
      if (audio.paused) {
        audio.play();
        btn.textContent = '♫';
      } else {
        audio.pause();
        btn.textContent = '❚❚';
      }
    }

    function copyAccount(num) {
      navigator.clipboard.writeText(num).then(() => {
        alert('Nomor rekening berhasil disalin: ' + num);
      }).catch(() => {
        alert('Silakan salin manual: ' + num);
      });
    }

    // Countdown Timer
    ${
      inv.event_date
        ? html`
      const eventTime = new Date('${inv.event_date}T${inv.event_time ? inv.event_time.replace(/ WIB| WITA| WIT/, "") : "10:00:00"}').getTime();
      function updateCountdown() {
        const now = Date.now();
        const diff = eventTime - now;
        if (diff <= 0) return;
        const d = Math.floor(diff / (1000 * 60 * 60 * 24));
        const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
        const m = Math.floor((diff / (1000 * 60)) % 60);
        const s = Math.floor((diff / 1000) % 60);
        const elD = document.getElementById('cdDays');
        const elH = document.getElementById('cdHours');
        const elM = document.getElementById('cdMinutes');
        const elS = document.getElementById('cdSeconds');
        if (elD) elD.textContent = String(d).padStart(2, '0');
        if (elH) elH.textContent = String(h).padStart(2, '0');
        if (elM) elM.textContent = String(m).padStart(2, '0');
        if (elS) elS.textContent = String(s).padStart(2, '0');
      }
      setInterval(updateCountdown, 1000);
      updateCountdown();
    `
        : ""
    }

    // Submit RSVP
    async function submitRsvp(e) {
      e.preventDefault();
      const statusEl = document.getElementById('rsvpStatus');
      const btn = document.getElementById('rsvpBtn');

      const guest_name = document.getElementById('rsvpName').value.trim();
      const attendance = document.getElementById('rsvpAttendance').value;
      const total_people = parseInt(document.getElementById('rsvpPeople').value, 10);
      const message = document.getElementById('rsvpMessage').value.trim();

      statusEl.textContent = 'Mengirim konfirmasi...';
      statusEl.style.color = 'var(--color-graphite)';
      btn.disabled = true;

      try {
        const res = await fetch('/rsvp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guest_name, attendance, total_people, message })
        });
        const data = await res.json();
        if (data.success) {
          statusEl.textContent = '✓ ' + data.message;
          statusEl.style.color = 'var(--color-ink)';
          document.getElementById('rsvpForm').reset();
          setTimeout(() => window.location.reload(), 1500);
        } else {
          statusEl.textContent = '✗ ' + (data.error?.message || 'Gagal mengirim RSVP.');
          statusEl.style.color = 'var(--color-ink)';
          btn.disabled = false;
        }
      } catch (err) {
        statusEl.textContent = '✗ Terjadi kesalahan jaringan.';
        statusEl.style.color = 'var(--color-ink)';
        btn.disabled = false;
      }
    }
  </script>
</body>
</html>`;
}

export default { handlePublicInvitation };
