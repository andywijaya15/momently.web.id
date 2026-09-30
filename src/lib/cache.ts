/**
 * Helper Cloudflare Cache API untuk halaman publik undangan
 */

export function createCacheKey(request: Request, slug?: string): Request {
  try {
    const url = new URL(request.url);
    const host =
      request.headers.get("x-forwarded-host") ||
      request.headers.get("host") ||
      (slug ? `${slug}.momently.web.id` : url.host);
    const cleanHost = host.split(":")[0];
    const normalizedUrl = `https://${cleanHost}${url.pathname}${url.search}`;
    return new Request(normalizedUrl, { method: "GET" });
  } catch {
    return request;
  }
}

export async function getCachedResponse(
  request: Request,
  slug?: string
): Promise<Response | null> {
  try {
    const cache = (caches as unknown as { default?: Cache })?.default;
    if (!cache) return null;
    const key = createCacheKey(request, slug);
    const matched = await cache.match(key);
    if (!matched) return null;

    // Response dari cache.match() memiliki headers immutable di Cloudflare Workers.
    // Kembalikan Response baru dengan Headers yang mutable agar middleware tidak error.
    return new Response(matched.body, {
      status: matched.status,
      statusText: matched.statusText,
      headers: new Headers(matched.headers),
    });
  } catch {
    return null;
  }
}

export async function setCachedResponse(
  request: Request,
  response: Response,
  slug?: string,
  ttlSeconds = 300
): Promise<void> {
  try {
    const cache = (caches as unknown as { default?: Cache })?.default;
    if (!cache) return;

    const key = createCacheKey(request, slug);
    const clonedHeaders = new Headers(response.headers);
    clonedHeaders.set(
      "Cache-Control",
      `public, max-age=${ttlSeconds}, stale-while-revalidate=60`
    );
    const cloned = new Response(response.clone().body, {
      status: response.status,
      statusText: response.statusText,
      headers: clonedHeaders,
    });

    await cache.put(key, cloned);
  } catch {
    // Fallback diam jika Cache API belum siap di lingkungan dev lokal
  }
}

/**
 * Membersihkan cache halaman undangan publik saat terjadi pembaruan konten
 */
export async function purgeInvitationCache(slug: string): Promise<void> {
  try {
    const cache = (caches as unknown as { default?: Cache })?.default;
    if (!cache) return;

    const targetUrl = `https://${slug}.momently.web.id/`;
    await Promise.all([
      cache.delete(new Request(targetUrl)),
      cache.delete(new Request(`http://localhost:8787/`)),
      cache.delete(new Request(`http://127.0.0.1:8787/`)),
    ]);
  } catch {
    // Fallback
  }
}
