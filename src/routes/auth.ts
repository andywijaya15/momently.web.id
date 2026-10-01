import { Hono } from "hono";
import type { Context } from "hono";
import type { AppContext } from "../types";
import type { User } from "../db/types";
import { generateRandomToken } from "../lib/crypto";
import {
  createSession,
  destroySession,
  setSessionCookie,
  clearSessionCookie,
  getSessionToken,
  validateSession,
  requireAuth,
  checkAndPromoteAdmin,
  isConfiguredAdminEmail,
} from "../lib/auth";
import { getLandingUrl } from "../lib/host";

const auth = new Hono<AppContext>();

/**
 * Redirect /auth/register & /auth/login langsung ke Google OAuth atau Dashboard jika sudah login
 */
auth.get("/register", async (c) => {
  const token = getSessionToken(c);
  if (token) {
    const sessionData = await validateSession(c.env.DB, token, c.env.JWT_SECRET);
    if (sessionData) {
      return c.redirect("/dashboard", 302);
    }
  }
  return c.redirect("/auth/google", 302);
});

auth.get("/login", async (c) => {
  const token = getSessionToken(c);
  if (token) {
    const sessionData = await validateSession(c.env.DB, token, c.env.JWT_SECRET);
    if (sessionData) {
      return c.redirect("/dashboard", 302);
    }
  }
  return c.redirect("/auth/google", 302);
});

/**
 * GET /auth/google
 * Inisialisasi alur login Google OAuth langsung ke consent screen Google
 * Jika sudah memiliki sesi login aktif, otomatis dialihkan ke /dashboard
 */
auth.get("/google", async (c) => {
  const token = getSessionToken(c);
  if (token) {
    const sessionData = await validateSession(c.env.DB, token, c.env.JWT_SECRET);
    if (sessionData) {
      return c.redirect("/dashboard", 302);
    }
  }

  const clientId = c.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return c.redirect(
      getLandingUrl(
        c,
        "/?error=" +
          encodeURIComponent("Google OAuth belum dikonfigurasi di server. Silakan hubungi admin.")
      ),
      302
    );
  }

  const origin = new URL(c.req.url).origin;
  const redirectUri = c.env.GOOGLE_REDIRECT_URI || `${origin}/auth/google/callback`;
  const state = generateRandomToken(16);

  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("state", state);
  googleAuthUrl.searchParams.set("access_type", "online");
  googleAuthUrl.searchParams.set("prompt", "select_account");

  return c.redirect(googleAuthUrl.toString(), 302);
});

/**
 * GET /auth/google/callback
 * Callback setelah user memberikan izin dari Google OAuth
 */
auth.get("/google/callback", async (c) => {
  const oauthError = c.req.query("error");
  if (oauthError) {
    return c.redirect(
      getLandingUrl(
        c,
        "/?error=" +
          encodeURIComponent(
            oauthError === "access_denied"
              ? "Otorisasi akun Google dibatalkan."
              : `Gagal otorisasi Google: ${oauthError}`
          )
      ),
      302
    );
  }

  const code = c.req.query("code");
  if (!code) {
    return c.redirect(
      getLandingUrl(c, "/?error=" + encodeURIComponent("Kode otorisasi Google tidak ditemukan.")),
      302
    );
  }

  const clientId = c.env.GOOGLE_CLIENT_ID;
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return c.redirect(
      getLandingUrl(
        c,
        "/?error=" +
          encodeURIComponent("Kredensial Google OAuth (Client ID / Secret) belum dikonfigurasi.")
      ),
      302
    );
  }

  const origin = new URL(c.req.url).origin;
  const redirectUri = c.env.GOOGLE_REDIRECT_URI || `${origin}/auth/google/callback`;

  try {
    // Tukar authorization code dengan access token
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = (await tokenResponse.json()) as {
      access_token?: string;
      id_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenResponse.ok || !tokenData.access_token) {
      console.error("Google token error:", tokenData);
      return c.redirect(
        "/?error=" +
          encodeURIComponent(
            `Gagal menukar token dengan Google: ${tokenData.error_description || tokenData.error || "Token invalid"}`
          ),
        302
      );
    }

    // Ambil info profil pengguna dari Google API
    const userinfoResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    const userinfo = (await userinfoResponse.json()) as {
      sub: string;
      email: string;
      name?: string;
      email_verified?: boolean;
    };

    if (!userinfo.sub || !userinfo.email) {
      return c.redirect(
        "/?error=" + encodeURIComponent("Data profil Google tidak lengkap."),
        302
      );
    }

    const googleId = userinfo.sub;
    const email = userinfo.email.toLowerCase().trim();
    const name = (userinfo.name || email.split("@")[0]).trim();
    const nowIso = new Date().toISOString();

    // Cari pengguna berdasarkan google_id atau email
    let user = await c.env.DB.prepare(
      "SELECT id, name, email, password_hash, google_id, email_verified_at, role, created_at FROM users WHERE google_id = ? OR email = ?"
    )
      .bind(googleId, email)
      .first<User>();

    if (user) {
      // Hubungkan google_id dan tandai email terverifikasi
      await c.env.DB.prepare(
        `UPDATE users
         SET google_id = COALESCE(google_id, ?),
             email_verified_at = COALESCE(email_verified_at, ?)
         WHERE id = ?`
      )
        .bind(googleId, nowIso, user.id)
        .run();

      user.email_verified_at = user.email_verified_at || nowIso;
    } else {
      // Buat akun baru (otomatis terverifikasi karena Google OAuth)
      const newUserId = crypto.randomUUID();
      await c.env.DB.prepare(
        `INSERT INTO users (id, name, email, google_id, email_verified_at, role, created_at)
         VALUES (?, ?, ?, ?, ?, 'user', ?)`
      )
        .bind(newUserId, name, email, googleId, nowIso, nowIso)
        .run();

      user = {
        id: newUserId,
        name,
        email,
        password_hash: null,
        google_id: googleId,
        email_verified_at: nowIso,
        role: "user",
        created_at: nowIso,
      };
    }

    // Bootstrap Admin: jika email ada di konfigurasi ADMIN_EMAILS
    if (isConfiguredAdminEmail(user.email, c.env.ADMIN_EMAILS)) {
      user.role = await checkAndPromoteAdmin(
        c.env.DB,
        user.id,
        user.email,
        true,
        c.env.ADMIN_EMAILS
      );
    }

    // Buat sesi JWT stateless (30 hari)
    const { token } = await createSession(user.id, c.env.JWT_SECRET);
    setSessionCookie(c, token);

    // Sukses, arahkan ke dashboard
    return c.redirect("/dashboard", 302);
  } catch (err) {
    console.error("Google OAuth error:", err);
    return c.redirect(
      getLandingUrl(
        c,
        "/?error=" +
          encodeURIComponent("Terjadi kesalahan sistem saat memproses login Google.")
      ),
      302
    );
  }
});

/**
 * POST /auth/logout & GET /auth/logout
 * Menghapus sesi server-side dan membersihkan cookie, lalu redirect ke beranda
 */
async function handleLogout(c: Context<AppContext>) {
  const token = getSessionToken(c);
  if (token) {
    await destroySession(c.env.DB, token);
  }
  clearSessionCookie(c);

  const acceptsHtml = Boolean(c.req.header("accept")?.includes("text/html"));
  if (acceptsHtml || c.req.method === "GET") {
    return c.redirect(getLandingUrl(c), 303);
  }

  return c.json({
    success: true,
    message: "Logout berhasil.",
  });
}

auth.post("/logout", handleLogout);
auth.get("/logout", handleLogout);

/**
 * GET /auth/me
 * Mengambil profil user yang sedang login
 */
auth.get("/me", requireAuth, (c) => {
  const user = c.get("user");
  return c.json({
    success: true,
    data: {
      user: {
        id: user?.id,
        name: user?.name,
        email: user?.email,
        role: user?.role,
        email_verified_at: user?.email_verified_at,
        created_at: user?.created_at,
      },
    },
  });
});

export default auth;
