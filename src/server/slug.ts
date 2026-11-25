import type {
  AttireStyle,
  CompanionPetKey,
  GuestAvatarKey,
  InvitationRecord,
  MusicTheme,
  VenueBgKey,
} from "../types";

export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  "www",
  "app",
  "api",
  "admin",
  "assets",
  "cdn",
  "mail",
  "u",
  "dashboard",
  "auth",
  "login",
  "register",
  "static",
  "public",
  "health",
]);

export const VALID_VENUES: ReadonlySet<VenueBgKey> = new Set([
  "venue_pendopo_courtyard",
  "venue_beach_ceremony",
  "venue_tea_garden",
  "venue_moonlit_lake_dock",
  "venue_orchid_glasshouse",
  "venue_lantern_courtyard",
  "venue_waterfall_garden",
  "venue_art_deco_ballroom",
]);

export const VALID_ATTIRES: ReadonlySet<AttireStyle> = new Set([
  "modern",
  "adat",
]);

export const VALID_PETS: ReadonlySet<CompanionPetKey> = new Set([
  "pet_bunny_ringbearer",
  "pet_cat_flowercrown",
  "pet_bird_loveletter",
  "pet_cloud_spirit",
]);

export const VALID_MUSIC: ReadonlySet<MusicTheme> = new Set([
  "gamelan",
  "romantis",
  "custom",
]);

export const VALID_GUEST_AVATARS: ReadonlySet<GuestAvatarKey> = new Set([
  "guest_man_batik",
  "guest_woman_dress",
  "guest_grandma_kebaya",
  "guest_grandpa_peci",
  "guest_flower_girl",
  "guest_page_boy",
  "guest_bridesmaid",
  "guest_best_man",
  "guest_wheelchair",
  "guest_elder_hijab",
]);

export function normalizeSlug(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function validateSlug(slug: string): { valid: boolean; error?: string } {
  if (!slug || slug.length < 3 || slug.length > 40) {
    return { valid: false, error: "Slug harus 3 sampai 40 karakter." };
  }
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) {
    return {
      valid: false,
      error: "Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung.",
    };
  }
  if (RESERVED_SLUGS.has(slug)) {
    return { valid: false, error: "Slug tersebut sudah dipesan oleh sistem." };
  }
  return { valid: true };
}

export function sanitizePresets(
  input: Partial<InvitationRecord>
): Pick<
  InvitationRecord,
  "venue_bg" | "attire_style" | "companion_pet" | "music_theme"
> {
  const venue_bg: VenueBgKey = VALID_VENUES.has(input.venue_bg as VenueBgKey)
    ? (input.venue_bg as VenueBgKey)
    : "venue_pendopo_courtyard";
  const attire_style: AttireStyle = VALID_ATTIRES.has(
    input.attire_style as AttireStyle
  )
    ? (input.attire_style as AttireStyle)
    : "adat";
  const companion_pet: CompanionPetKey = VALID_PETS.has(
    input.companion_pet as CompanionPetKey
  )
    ? (input.companion_pet as CompanionPetKey)
    : "pet_bunny_ringbearer";
  const music_theme: MusicTheme = VALID_MUSIC.has(
    input.music_theme as MusicTheme
  )
    ? (input.music_theme as MusicTheme)
    : "gamelan";

  return { venue_bg, attire_style, companion_pet, music_theme };
}

export function sanitizeGuestAvatar(raw?: string): GuestAvatarKey {
  return VALID_GUEST_AVATARS.has(raw as GuestAvatarKey)
    ? (raw as GuestAvatarKey)
    : "guest_man_batik";
}

export function stripHtmlTags(raw: unknown, maxLen = 500): string {
  return String(raw ?? "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]*>/g, "")
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSafeUrl(raw: unknown, maxLen = 300): string {
  const cleaned = stripHtmlTags(raw, maxLen).trim();
  if (!cleaned) return "";
  if (
    /^https?:\/\//i.test(cleaned) ||
    (cleaned.startsWith("/assets/") && !cleaned.includes(".."))
  ) {
    return cleaned;
  }
  return "";
}
