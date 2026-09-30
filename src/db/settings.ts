interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DEFAULT_CACHE_TTL_MS = 60 * 1000; // 60 seconds
const memoryCache = new Map<string, CacheEntry<unknown>>();

/**
 * Mendapatkan nilai setting dari cache in-memory atau D1.
 * Query menggunakan prepared statement (.bind()).
 */
export async function getSetting<T>(
  db: D1Database,
  key: string,
  defaultValue: T | null = null,
  ttlMs = DEFAULT_CACHE_TTL_MS
): Promise<T | null> {
  const now = Date.now();
  const cached = memoryCache.get(key);

  if (cached && cached.expiresAt > now) {
    return cached.value as T;
  }

  const statement = db
    .prepare("SELECT value_json FROM settings WHERE key = ?")
    .bind(key);

  const row = await statement.first<{ value_json: string }>();

  if (!row) {
    return defaultValue;
  }

  try {
    const parsed = JSON.parse(row.value_json) as T;
    memoryCache.set(key, {
      value: parsed,
      expiresAt: now + ttlMs,
    });
    return parsed;
  } catch (error) {
    console.error(`Gagal parsing value_json untuk setting ${key}:`, error);
    return defaultValue;
  }
}

/**
 * Menyimpan atau memperbarui setting ke tabel D1 dan membersihkan cache.
 */
export async function setSetting<T>(
  db: D1Database,
  key: string,
  value: T
): Promise<void> {
  const jsonString = JSON.stringify(value);
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO settings (key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    )
    .bind(key, jsonString, now)
    .run();

  // Invalidate memory cache
  memoryCache.delete(key);
}

/**
 * Membersihkan cache in-memory untuk setting tertentu atau semua setting.
 */
export function invalidateSettingCache(key?: string): void {
  if (key) {
    memoryCache.delete(key);
  } else {
    memoryCache.clear();
  }
}
