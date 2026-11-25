import type { Client } from "@libsql/client";
import type { UserRecord } from "../types";

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i++) {
    arr[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return arr;
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toHex(digest);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 25000, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return `pbkdf2:${toHex(salt)}:${toHex(bits)}`;
}

export async function verifyPassword(
  password: string,
  stored: string
): Promise<boolean> {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "pbkdf2") return false;
  const salt = fromHex(parts[1]);
  const expectedHex = parts[2];
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt as unknown as BufferSource,
      iterations: 25000,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return toHex(bits) === expectedHex;
}

export async function createSession(
  db: Client,
  userId: string
): Promise<string> {
  const rawToken =
    crypto.randomUUID().replace(/-/g, "") +
    crypto.randomUUID().replace(/-/g, "");
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + 14 * 24 * 60 * 60 * 1000
  ).toISOString();

  await db.execute({
    sql: `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
          VALUES (?, ?, ?, ?, ?)`,
    args: [crypto.randomUUID(), userId, tokenHash, expiresAt, now.toISOString()],
  });

  return rawToken;
}

export async function getUserBySessionToken(
  db: Client,
  rawToken: string
): Promise<UserRecord | null> {
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const res = await db.execute({
    sql: `SELECT u.id, u.email, u.name, u.role, u.created_at
          FROM sessions s
          JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ? AND s.expires_at > ?
          LIMIT 1`,
    args: [tokenHash, nowIso],
  });
  if (res.rows.length === 0) return null;
  return res.rows[0] as unknown as UserRecord;
}

export function extractSessionToken(cookieHeader?: string | null): string | null {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(/(?:^|;\s*)momently_session=([^;]+)/);
  return match ? decodeURIComponent(match[1].trim()) : null;
}
