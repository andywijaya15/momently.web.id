import { getSetting } from "../db/settings";
import { isReservedSlug } from "./host";

export const DEFAULT_BANNED_WORDS = [
  "judi",
  "slot",
  "porn",
  "bokep",
  "penipuan",
  "scam",
  "narkoba",
  "sara",
  "kasino",
  "togel",
];

export interface SlugValidationResult {
  valid: boolean;
  error?: string;
  normalizedSlug?: string;
}

/**
 * Memvalidasi format, reserved words, kata terlarang, dan keunikan slug.
 * Format: 3-40 karakter, lowercase, alphanumeric dan tanda hubung (-).
 */
export async function validateSlug(
  db: D1Database,
  rawSlug: string,
  excludeInvitationId?: string
): Promise<SlugValidationResult> {
  if (!rawSlug) {
    return { valid: false, error: "Slug wajib diisi." };
  }

  const slug = rawSlug.trim().toLowerCase();

  // 1. Validasi panjang (3-40 karakter)
  if (slug.length < 3 || slug.length > 40) {
    return {
      valid: false,
      error: "Panjang slug harus antara 3 hingga 40 karakter.",
    };
  }

  // 2. Validasi format karakter (lowercase huruf/angka/strip, tidak boleh di awal/akhir)
  const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  if (!slugRegex.test(slug)) {
    return {
      valid: false,
      error:
        "Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung (-) di tengah.",
    };
  }

  // 3. Validasi reserved words
  const isReserved = await isReservedSlug(db, slug);
  if (isReserved) {
    return {
      valid: false,
      error: `Slug '${slug}' dicadangkan untuk sistem dan tidak dapat digunakan.`,
    };
  }

  // 4. Validasi kata terlarang / ofensif
  const bannedWords = await getSetting<string[]>(
    db,
    "banned_words",
    DEFAULT_BANNED_WORDS
  );
  const activeBannedWords = bannedWords || DEFAULT_BANNED_WORDS;

  for (const word of activeBannedWords) {
    if (slug.includes(word.toLowerCase())) {
      return {
        valid: false,
        error: "Slug mengandung kata yang tidak diizinkan oleh sistem.",
      };
    }
  }

  // 5. Validasi keunikan di database
  let checkQuery = "SELECT id FROM invitations WHERE slug = ? AND deleted_at IS NULL";
  const params: unknown[] = [slug];

  if (excludeInvitationId) {
    checkQuery += " AND id != ?";
    params.push(excludeInvitationId);
  }

  const existing = await db
    .prepare(checkQuery)
    .bind(...params)
    .first<{ id: string }>();

  if (existing) {
    return {
      valid: false,
      error: `Slug '${slug}' sudah digunakan. Silakan pilih slug yang lain.`,
    };
  }

  return { valid: true, normalizedSlug: slug };
}
