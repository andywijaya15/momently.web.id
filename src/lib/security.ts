import type { Context } from "hono";

// Daftar domain email disposable populer yang dilarang
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "10minutemail.com",
  "tempmail.com",
  "guerrillamail.com",
  "guerrillamail.block",
  "sharklasers.com",
  "grr.la",
  "guerrillamail.biz",
  "guerrillamail.de",
  "guerrillamail.net",
  "guerrillamail.org",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
  "cool.fr.nf",
  "jetable.fr.nf",
  "courriel.fr.nf",
  "moncourrier.fr.nf",
  "monemail.fr.nf",
  "monmail.fr.nf",
  "trashmail.com",
  "trashmail.net",
  "trashmail.org",
  "dispostable.com",
  "temp-mail.org",
  "fakemailgenerator.com",
  "throwawaymail.com",
  "getairmail.com",
  "mohmal.com",
  "generator.email",
]);

/**
 * Memeriksa apakah email menggunakan domain disposable / sekali pakai
 */
export function isDisposableEmail(email: string): boolean {
  if (!email || !email.includes("@")) {
    return true;
  }
  const domain = email.split("@")[1].toLowerCase().trim();
  return DISPOSABLE_EMAIL_DOMAINS.has(domain);
}

/**
 * Mengambil IP klien dari header Cloudflare atau standar proxy
 */
export function getClientIp(c: Context): string {
  const cfIp = c.req.header("cf-connecting-ip");
  if (cfIp) return cfIp;

  const forwardedFor = c.req.header("x-forwarded-for");
  if (forwardedFor) {
    const ips = forwardedFor.split(",").map((ip) => ip.trim());
    if (ips[0]) return ips[0];
  }

  const realIp = c.req.header("x-real-ip");
  if (realIp) return realIp;

  return "127.0.0.1";
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: string;
}

/**
 * Rate Limiter berbasis tabel D1 rate_limits.
 * Menggunakan prepared statements (.bind()).
 */
export async function checkRateLimit(
  db: D1Database,
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const now = new Date();
  const nowIso = now.toISOString();

  const existing = await db
    .prepare("SELECT count, reset_at FROM rate_limits WHERE key = ?")
    .bind(key)
    .first<{ count: number; reset_at: string }>();

  if (existing && new Date(existing.reset_at) > now) {
    if (existing.count >= maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: existing.reset_at,
      };
    }

    const nextCount = existing.count + 1;
    await db
      .prepare("UPDATE rate_limits SET count = ? WHERE key = ?")
      .bind(nextCount, key)
      .run();

    return {
      allowed: true,
      remaining: maxRequests - nextCount,
      resetAt: existing.reset_at,
    };
  }

  // Row belum ada atau sudah kedaluwarsa (reset)
  const resetDate = new Date(now.getTime() + windowSeconds * 1000);
  const resetAtIso = resetDate.toISOString();

  await db
    .prepare(
      `INSERT INTO rate_limits (key, count, reset_at)
       VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at`
    )
    .bind(key, resetAtIso)
    .run();

  return {
    allowed: true,
    remaining: maxRequests - 1,
    resetAt: resetAtIso,
  };
}
