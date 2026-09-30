import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { sign, verify } from "hono/jwt";
import type { AppContext } from "../types";
import type { User, Session, UserRole } from "../db/types";

export const SESSION_COOKIE_NAME = "momently_session";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 3600; // 30 days
const DEFAULT_JWT_SECRET = "momently-super-secret-jwt-default-key-32chars";

function getJwtSecret(secret?: string): string {
  return secret || DEFAULT_JWT_SECRET;
}

/**
 * Menyimpan session token dalam cookie host-only.
 * Sesuai PRD: cookie HttpOnly, Secure, SameSite=Lax, TANPA atribut Domain
 * agar cookie tidak terkirim ke subdomain lain ({slug}.momently.web.id).
 */
export function setSessionCookie(
  c: Context<AppContext>,
  token: string,
  maxAge = SESSION_MAX_AGE_SECONDS
): void {
  const isSecure =
    c.req.url.startsWith("https://") ||
    c.env.ENVIRONMENT === "production" ||
    c.req.header("x-forwarded-proto") === "https";

  setCookie(c, SESSION_COOKIE_NAME, token, {
    path: "/",
    httpOnly: true,
    secure: isSecure,
    sameSite: "Lax",
    maxAge: maxAge,
    // CATATAN: TIDAK MENYETEL domain: "..." agar menjadi cookie HOST-ONLY
  });
}

/**
 * Menghapus session cookie dari browser klien
 */
export function clearSessionCookie(c: Context<AppContext>): void {
  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: "/",
  });
}

/**
 * Mengambil token sesi dari cookie request
 */
export function getSessionToken(c: Context<AppContext>): string | undefined {
  return getCookie(c, SESSION_COOKIE_NAME);
}

/**
 * Membuat sesi JWT baru (stateless).
 * Menghasilkan token JWT bertanda tangan HMAC SHA-256 yang berisi user_id dan masa berlaku.
 */
export async function createSession(
  userId: string,
  secret?: string,
  durationDays = 30
): Promise<{ token: string; session: Session }> {
  const jwtSecret = getJwtSecret(secret);
  const nowSeconds = Math.floor(Date.now() / 1000);
  const expSeconds = nowSeconds + durationDays * 24 * 3600;

  const payload = {
    sub: userId,
    iat: nowSeconds,
    exp: expSeconds,
  };

  const token = await sign(payload, jwtSecret, "HS256");

  const session: Session = {
    id: token,
    user_id: userId,
    expires_at: new Date(expSeconds * 1000).toISOString(),
    created_at: new Date(nowSeconds * 1000).toISOString(),
  };

  return { token, session };
}

/**
 * Memvalidasi sesi JWT berdasarkan token dari cookie request dan mengambil profil user dari DB.
 */
export async function validateSession(
  db: D1Database,
  token: string,
  secret?: string
): Promise<{ user: User; session: Session } | null> {
  const jwtSecret = getJwtSecret(secret);

  try {
    const payload = await verify(token, jwtSecret, "HS256");
    if (!payload || !payload.sub || typeof payload.sub !== "string") {
      return null;
    }

    const userId = payload.sub;

    const user = await db
      .prepare(
        `SELECT id, name, email, password_hash, google_id, email_verified_at, role, created_at
         FROM users
         WHERE id = ?`
      )
      .bind(userId)
      .first<User>();

    if (!user) {
      return null;
    }

    const session: Session = {
      id: token,
      user_id: user.id,
      expires_at: payload.exp
        ? new Date((payload.exp as number) * 1000).toISOString()
        : new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
      created_at: payload.iat
        ? new Date((payload.iat as number) * 1000).toISOString()
        : new Date().toISOString(),
    };

    return { user, session };
  } catch (_err) {
    return null;
  }
}

/**
 * Menghapus sesi: Karena JWT bersifat stateless, pembersihan cookie klien sudah cukup.
 */
export async function destroySession(
  _db?: D1Database,
  _token?: string
): Promise<void> {
  // Stateless JWT: sesi berakhir saat cookie dibersihkan di klien
}

/**
 * Memeriksa apakah email ada di konfigurasi ADMIN_EMAILS
 */
export function isConfiguredAdminEmail(
  email: string,
  adminEmailsConfig?: string
): boolean {
  if (!adminEmailsConfig || !email) return false;
  const list = adminEmailsConfig
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase().trim());
}

/**
 * Memeriksa dan memperbarui role user menjadi 'admin' jika email ada di ADMIN_EMAILS dan terverifikasi
 */
export async function checkAndPromoteAdmin(
  db: D1Database,
  userId: string,
  email: string,
  isVerified: boolean,
  adminEmailsConfig?: string
): Promise<UserRole> {
  if (isVerified && isConfiguredAdminEmail(email, adminEmailsConfig)) {
    await db
      .prepare("UPDATE users SET role = 'admin' WHERE id = ? AND role != 'admin'")
      .bind(userId)
      .run();
    return "admin";
  }
  return "user";
}

/**
 * Helper: Mengecek apakah request berasal dari navigasi browser halaman HTML (bukan panggilan API)
 */
function isHtmlPageRequest(c: Context<AppContext>): boolean {
  if (c.req.path.startsWith("/api/")) {
    return false;
  }
  const accept = c.req.header("accept") || "";
  const secFetchDest = c.req.header("sec-fetch-dest") || "";
  return accept.includes("text/html") || secFetchDest === "document";
}

/**
 * Middleware: Memeriksa autentikasi sesi user (JWT)
 * Jika akses dari browser tanpa login, langsung dialihkan (redirect 302) ke /auth/google.
 * Jika akses API, kembalikan respons 401 Unauthorized JSON.
 */
export const requireAuth: MiddlewareHandler<AppContext> = async (c, next) => {
  const token = getSessionToken(c);
  const isHtml = isHtmlPageRequest(c);

  if (!token) {
    if (isHtml) {
      return c.redirect("/auth/google", 302);
    }
    return c.json(
      {
        success: false,
        error: { message: "Autentikasi dibutuhkan. Silakan login terlebih dahulu." },
      },
      401
    );
  }

  const result = await validateSession(c.env.DB, token, c.env.JWT_SECRET);
  if (!result) {
    clearSessionCookie(c);
    if (isHtml) {
      return c.redirect("/auth/google", 302);
    }
    return c.json(
      {
        success: false,
        error: { message: "Sesi tidak valid atau telah kedaluwarsa." },
      },
      401
    );
  }

  // Jika user sudah terverifikasi dan ada di ADMIN_EMAILS tapi role-nya belum admin, promosikan
  if (
    result.user.role !== "admin" &&
    result.user.email_verified_at &&
    isConfiguredAdminEmail(result.user.email, c.env.ADMIN_EMAILS)
  ) {
    await checkAndPromoteAdmin(
      c.env.DB,
      result.user.id,
      result.user.email,
      true,
      c.env.ADMIN_EMAILS
    );
    result.user.role = "admin";
  }

  c.set("user", result.user);
  c.set("session", result.session);
  await next();
};

/**
 * Middleware: Memeriksa apakah email user sudah diverifikasi
 */
export const requireVerified: MiddlewareHandler<AppContext> = async (c, next) => {
  const user = c.get("user");
  const isHtml = isHtmlPageRequest(c);

  if (!user) {
    if (isHtml) {
      return c.redirect("/auth/google", 302);
    }
    return c.json(
      {
        success: false,
        error: { message: "Autentikasi dibutuhkan." },
      },
      401
    );
  }

  if (!user.email_verified_at) {
    if (isHtml) {
      return c.redirect("/dashboard", 302);
    }
    return c.json(
      {
        success: false,
        error: {
          code: "EMAIL_UNVERIFIED",
          message: "Email belum diverifikasi. Silakan periksa inbox email Anda.",
        },
      },
      403
    );
  }

  await next();
};

/**
 * Middleware: Memeriksa apakah user memiliki role 'admin'
 */
export const requireAdmin: MiddlewareHandler<AppContext> = async (c, next) => {
  const user = c.get("user");
  const isHtml = isHtmlPageRequest(c);

  if (!user) {
    if (isHtml) {
      return c.redirect("/auth/google", 302);
    }
    return c.json(
      {
        success: false,
        error: { message: "Autentikasi dibutuhkan." },
      },
      401
    );
  }

  if (user.role !== "admin") {
    if (isHtml) {
      return c.redirect("/dashboard", 302);
    }
    return c.json(
      {
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "Akses ditolak: Memerlukan role administrator.",
        },
      },
      403
    );
  }

  await next();
};
