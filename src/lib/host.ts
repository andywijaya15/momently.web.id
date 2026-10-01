import type { Context } from "hono";
import type { AppContext } from "../types";
import { getSetting } from "../db/settings";

export const BASE_DOMAIN = "momently.web.id";

export const DEFAULT_RESERVED_SLUGS = [
  "www",
  "app",
  "api",
  "admin",
  "mail",
  "static",
  "cdn",
  "assets",
  "docs",
  "help",
  "support",
  "blog",
  "dev",
  "staging",
  "test",
  "dashboard",
  "billing",
  "webhook",
  "login",
  "register",
  "status",
  "health",
];

export type HostType =
  | { type: "landing" }
  | { type: "app" }
  | { type: "invitation"; slug: string }
  | { type: "reserved"; slug: string };

/**
 * Mengekstrak dan menormalisasi hostname dari request.
 * Menghapus port jika ada, dan mendukung override untuk testing/dev.
 */
export function getNormalizedHost(c: Context<AppContext>): string {
  let fallbackHostname = "";
  try {
    fallbackHostname = new URL(c.req.url).hostname;
  } catch {
    fallbackHostname = "";
  }

  // Dukungan override khusus via query param atau header saat testing
  const overrideHost =
    c.req.query("_host") ||
    c.req.header("x-forwarded-host") ||
    c.req.header("host") ||
    fallbackHostname;

  // Ambil host tanpa port
  const hostWithoutPort = overrideHost.split(":")[0].trim().toLowerCase();
  return hostWithoutPort;
}

/**
 * Memeriksa apakah suatu slug termasuk dalam daftar reserved words
 */
export async function isReservedSlug(
  db: D1Database,
  slug: string
): Promise<boolean> {
  const normalizedSlug = slug.toLowerCase().trim();
  const reservedList = await getSetting<string[]>(
    db,
    "reserved_slugs",
    DEFAULT_RESERVED_SLUGS
  );

  return (reservedList || DEFAULT_RESERVED_SLUGS).includes(normalizedSlug);
}

/**
 * Menganalisis host request dan mengklasifikasikan jenis routing
 */
export async function parseHost(
  c: Context<AppContext>
): Promise<HostType> {
  const host = getNormalizedHost(c);

  // 1. Landing Page: momently.web.id atau www.momently.web.id
  if (host === BASE_DOMAIN || host === `www.${BASE_DOMAIN}`) {
    return { type: "landing" };
  }

  // 2. App & API Dashboard: app.momently.web.id
  if (host === `app.${BASE_DOMAIN}`) {
    return { type: "app" };
  }

  // 3. Subdomain: {slug}.momently.web.id
  if (host.endsWith(`.${BASE_DOMAIN}`)) {
    const slug = host.slice(0, -(BASE_DOMAIN.length + 1)).toLowerCase();

    // Cek apakah slug adalah reserved keyword
    const isReserved = await isReservedSlug(c.env.DB, slug);
    if (isReserved) {
      return { type: "reserved", slug };
    }

    return { type: "invitation", slug };
  }

  // Fallback untuk akses via IP atau localhost saat dev:
  // Jika path adalah root (/) atau legal pages -> arahkan ke landing
  // Rute lainnya (/api, /auth, /health, /dashboard, dll) -> arahkan ke app
  const path = c.req.path;
  if (path === "/" || path === "" || path === "/terms" || path === "/privacy") {
    return { type: "landing" };
  }

  return { type: "app" };
}

export function isLocalEnvironment(c: Context<AppContext>): boolean {
  return (
    !c.req.header("cf-ray") &&
    (c.req.url.includes("localhost") ||
      c.req.url.includes("127.0.0.1") ||
      c.env.ENVIRONMENT !== "production")
  );
}

export function getLandingUrl(c: Context<AppContext>, path = "/"): string {
  if (isLocalEnvironment(c)) {
    return path;
  }
  const cleanPath = path === "/" ? "" : path.startsWith("/") ? path : `/${path}`;
  return `https://${BASE_DOMAIN}${cleanPath}`;
}

