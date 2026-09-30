import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { AppContext } from "../types";
import type { User, Session, UserRole } from "../db/types";
import { generateRandomToken, sha256 } from "./crypto";

export const SESSION_COOKIE_NAME = "momently_session";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 3600; // 30 days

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
 * Membuat sesi baru di tabel `sessions`.
 * Token mentah dikirim ke user, sedangkan yang disimpan di DB adalah hash SHA-256 token.
 */
export async function createSession(
  db: D1Database,
  userId: string,
  durationDays = 30
): Promise<{ token: string; session: Session }> {
  const token = generateRandomToken(32);
  const tokenHash = await sha256(token);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + durationDays * 24 * 3600 * 1000
  ).toISOString();
  const createdAt = now.toISOString();

  await db
    .prepare(
      `INSERT INTO sessions (id, user_id, expires_at, created_at)
       VALUES (?, ?, ?, ?)`
    )
    .bind(tokenHash, userId, expiresAt, createdAt)
    .run();

  const session: Session = {
    id: tokenHash,
    user_id: userId,
    expires_at: expiresAt,
    created_at: createdAt,
  };

  return { token, session };
}

/**
 * Memvalidasi sesi berdasarkan token mentah dari cookie
 */
export async function validateSession(
  db: D1Database,
  token: string
): Promise<{ user: User; session: Session } | null> {
  const tokenHash = await sha256(token);
  const nowIso = new Date().toISOString();

  interface SessionUserRow {
    session_id: string;
    session_user_id: string;
    session_expires_at: string;
    session_created_at: string;
    user_id: string;
    user_name: string;
    user_email: string;
    user_password_hash: string | null;
    user_google_id: string | null;
    user_email_verified_at: string | null;
    user_role: UserRole;
    user_created_at: string;
  }

  const row = await db
    .prepare(
      `SELECT
        s.id AS session_id,
        s.user_id AS session_user_id,
        s.expires_at AS session_expires_at,
        s.created_at AS session_created_at,
        u.id AS user_id,
        u.name AS user_name,
        u.email AS user_email,
        u.password_hash AS user_password_hash,
        u.google_id AS user_google_id,
        u.email_verified_at AS user_email_verified_at,
        u.role AS user_role,
        u.created_at AS user_created_at
       FROM sessions s
       JOIN users u ON s.user_id = u.id
       WHERE s.id = ? AND s.expires_at > ?`
    )
    .bind(tokenHash, nowIso)
    .first<SessionUserRow>();

  if (!row) {
    return null;
  }

  const session: Session = {
    id: row.session_id,
    user_id: row.session_user_id,
    expires_at: row.session_expires_at,
    created_at: row.session_created_at,
  };

  const user: User = {
    id: row.user_id,
    name: row.user_name,
    email: row.user_email,
    password_hash: row.user_password_hash,
    google_id: row.user_google_id,
    email_verified_at: row.user_email_verified_at,
    role: row.user_role,
    created_at: row.user_created_at,
  };

  return { user, session };
}

/**
 * Menghapus sesi dari database saat logout
 */
export async function destroySession(
  db: D1Database,
  token: string
): Promise<void> {
  const tokenHash = await sha256(token);
  await db
    .prepare("DELETE FROM sessions WHERE id = ?")
    .bind(tokenHash)
    .run();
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
 * Middleware: Memeriksa autentikasi sesi user
 */
export const requireAuth: MiddlewareHandler<AppContext> = async (c, next) => {
  const token = getSessionToken(c);
  if (!token) {
    return c.json(
      {
        success: false,
        error: { message: "Autentikasi dibutuhkan. Silakan login terlebih dahulu." },
      },
      401
    );
  }

  const result = await validateSession(c.env.DB, token);
  if (!result) {
    clearSessionCookie(c);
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
  if (!user) {
    return c.json(
      {
        success: false,
        error: { message: "Autentikasi dibutuhkan." },
      },
      401
    );
  }

  if (!user.email_verified_at) {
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
  if (!user) {
    return c.json(
      {
        success: false,
        error: { message: "Autentikasi dibutuhkan." },
      },
      401
    );
  }

  if (user.role !== "admin") {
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
