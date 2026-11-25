import { createClient, type Client } from "@libsql/client";
import type {
  InvitationBundle,
  InvitationRecord,
  EventItem,
  LoveStoryItem,
  GalleryPhotoItem,
  GiftAccountItem,
  GuestItem,
  RsvpItem,
} from "../types";

export const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS invitations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    slug TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    venue_bg TEXT NOT NULL DEFAULT 'venue_pendopo_courtyard',
    attire_style TEXT NOT NULL DEFAULT 'adat' CHECK (attire_style IN ('modern', 'adat')),
    companion_pet TEXT NOT NULL DEFAULT 'pet_bunny_ringbearer',
    music_theme TEXT NOT NULL DEFAULT 'gamelan' CHECK (music_theme IN ('gamelan', 'romantis', 'custom')),
    music_url TEXT,
    groom_name TEXT NOT NULL,
    groom_nickname TEXT NOT NULL,
    groom_parents TEXT,
    groom_instagram TEXT,
    groom_photo_url TEXT,
    bride_name TEXT NOT NULL,
    bride_nickname TEXT NOT NULL,
    bride_parents TEXT,
    bride_instagram TEXT,
    bride_photo_url TEXT,
    wedding_date TEXT NOT NULL,
    opening_quote TEXT,
    dress_code TEXT,
    livestream_url TEXT,
    shuttle_info TEXT,
    wheelchair_accessible INTEGER NOT NULL DEFAULT 1,
    views_count INTEGER NOT NULL DEFAULT 0,
    published_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_invitations_user_id ON invitations(user_id)`,
  `CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    event_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT,
    venue_name TEXT NOT NULL,
    address TEXT,
    map_url TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_events_invitation_id ON events(invitation_id)`,
  `CREATE TABLE IF NOT EXISTS love_stories (
    id TEXT PRIMARY KEY,
    invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    period TEXT NOT NULL,
    title TEXT NOT NULL,
    story TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS gallery_photos (
    id TEXT PRIMARY KEY,
    invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    caption TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS gift_accounts (
    id TEXT PRIMARY KEY,
    invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    bank_name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    account_holder TEXT NOT NULL,
    qris_url TEXT,
    shipping_address TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS guests (
    id TEXT PRIMARY KEY,
    invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    phone TEXT,
    group_name TEXT,
    guest_code TEXT,
    opened_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_guests_invitation_id ON guests(invitation_id)`,
  `CREATE TABLE IF NOT EXISTS rsvps (
    id TEXT PRIMARY KEY,
    invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    guest_name TEXT NOT NULL,
    attendance TEXT NOT NULL CHECK (attendance IN ('hadir', 'tidak_hadir', 'ragu')),
    pax INTEGER NOT NULL DEFAULT 1,
    message TEXT,
    avatar_key TEXT NOT NULL DEFAULT 'guest_man_batik',
    is_hidden INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_rsvps_invitation_id ON rsvps(invitation_id)`,
];

export function createDbClient(env?: {
  TURSO_DATABASE_URL?: string;
  TURSO_AUTH_TOKEN?: string;
}): Client {
  const url =
    env?.TURSO_DATABASE_URL ||
    (typeof process !== "undefined" ? process.env.TURSO_DATABASE_URL : undefined) ||
    "file:local.db";
  const authToken =
    env?.TURSO_AUTH_TOKEN ||
    (typeof process !== "undefined" ? process.env.TURSO_AUTH_TOKEN : undefined);
  return createClient(authToken ? { url, authToken } : { url });
}

export async function initSchema(db: Client): Promise<void> {
  for (const sql of SCHEMA_STATEMENTS) {
    await db.execute(sql);
  }
}

async function hydrateBundle(
  db: Client,
  invitation: InvitationRecord
): Promise<InvitationBundle> {
  const invId = invitation.id;
  const [eventsRes, storiesRes, photosRes, giftsRes, guestsRes, rsvpsRes] =
    await Promise.all([
      db.execute({
        sql: "SELECT * FROM events WHERE invitation_id = ? ORDER BY sort_order ASC",
        args: [invId],
      }),
      db.execute({
        sql: "SELECT * FROM love_stories WHERE invitation_id = ? ORDER BY sort_order ASC",
        args: [invId],
      }),
      db.execute({
        sql: "SELECT * FROM gallery_photos WHERE invitation_id = ? ORDER BY sort_order ASC",
        args: [invId],
      }),
      db.execute({
        sql: "SELECT * FROM gift_accounts WHERE invitation_id = ? ORDER BY sort_order ASC",
        args: [invId],
      }),
      db.execute({
        sql: "SELECT * FROM guests WHERE invitation_id = ? ORDER BY created_at DESC",
        args: [invId],
      }),
      db.execute({
        sql: "SELECT * FROM rsvps WHERE invitation_id = ? AND is_hidden = 0 ORDER BY created_at DESC",
        args: [invId],
      }),
    ]);

  return {
    invitation,
    events: eventsRes.rows as unknown as EventItem[],
    love_stories: storiesRes.rows as unknown as LoveStoryItem[],
    gallery_photos: photosRes.rows as unknown as GalleryPhotoItem[],
    gift_accounts: giftsRes.rows as unknown as GiftAccountItem[],
    guests: guestsRes.rows as unknown as GuestItem[],
    rsvps: rsvpsRes.rows as unknown as RsvpItem[],
  };
}

export async function getInvitationBundleBySlug(
  db: Client,
  slug: string,
  includeDraft = false
): Promise<InvitationBundle | null> {
  const normalized = slug.toLowerCase().trim();
  const res = await db.execute({
    sql: includeDraft
      ? "SELECT * FROM invitations WHERE slug = ? LIMIT 1"
      : "SELECT * FROM invitations WHERE slug = ? AND status = 'published' LIMIT 1",
    args: [normalized],
  });
  if (res.rows.length === 0) return null;
  return hydrateBundle(db, res.rows[0] as unknown as InvitationRecord);
}

export async function getInvitationBundleById(
  db: Client,
  id: string
): Promise<InvitationBundle | null> {
  const res = await db.execute({
    sql: "SELECT * FROM invitations WHERE id = ? LIMIT 1",
    args: [id],
  });
  if (res.rows.length === 0) return null;
  return hydrateBundle(db, res.rows[0] as unknown as InvitationRecord);
}
