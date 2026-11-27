import { normalizeSlug, validateSlug } from "../server/slug";

const LEADING_TITLES = new Set([
  "dr.",
  "drg.",
  "prof.",
  "ir.",
  "h.",
  "hj.",
  "kh.",
  "drs.",
  "dra.",
  "apt.",
  "ns.",
  "ust.",
  "bpk.",
  "ibu",
]);

/** Extracts a clean first-word nickname from a full name, skipping common leading titles. */
export function deriveNickname(fullName: string): string {
  const tokens = String(fullName || "")
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);

  let idx = 0;
  while (idx < tokens.length && LEADING_TITLES.has(tokens[idx].toLowerCase())) {
    idx += 1;
  }

  const rawToken = tokens[idx] ?? "";
  return rawToken.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").slice(0, 60);
}

/** Derives a validated bride-first couple slug, or returns "" when incomplete/invalid. */
export function deriveCoupleSlug(brideNickname: string, groomNickname: string): string {
  const bride = String(brideNickname || "").trim();
  const groom = String(groomNickname || "").trim();
  if (!bride || !groom) return "";

  const candidate = normalizeSlug(`${bride}-${groom}`);
  return validateSlug(candidate).valid ? candidate : "";
}
