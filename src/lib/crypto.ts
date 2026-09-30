/**
 * Utility Kriptografi berbasis Web Crypto API standar untuk Cloudflare Workers
 */

const PBKDF2_ITERATIONS = 50000;
const PBKDF2_KEY_LEN = 32; // 256 bits

/**
 * Mengubah ArrayBuffer / Uint8Array menjadi string heksadesimal
 */
export function bufferToHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Mengubah string heksadesimal menjadi Uint8Array
 */
export function hexToBuffer(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/**
 * Menghasilkan token acak berbasis kriptografi yang aman
 */
export function generateRandomToken(bytes = 32): string {
  const randomBytes = new Uint8Array(bytes);
  crypto.getRandomValues(randomBytes);
  return bufferToHex(randomBytes);
}

/**
 * Menghitung hash SHA-256 dari string input
 */
export async function sha256(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return bufferToHex(hashBuffer);
}

/**
 * Melakukan hash password dengan PBKDF2 (SHA-256) menggunakan Web Crypto API
 * Format simpan: pbkdf2:sha256:<iterasi>:<saltHex>:<hashHex>
 */
export async function hashPassword(
  password: string,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    PBKDF2_KEY_LEN * 8
  );

  const saltHex = bufferToHex(salt);
  const hashHex = bufferToHex(derivedBits);

  return `pbkdf2:sha256:${iterations}:${saltHex}:${hashHex}`;
}

/**
 * Memverifikasi password terhadap hash PBKDF2 tersimpan
 */
export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 5 || parts[0] !== "pbkdf2" || parts[1] !== "sha256") {
    return false;
  }

  const iterations = parseInt(parts[2], 10);
  const salt = hexToBuffer(parts[3]);
  const expectedHashHex = parts[4];

  if (isNaN(iterations) || salt.length === 0 || !expectedHashHex) {
    return false;
  }

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    PBKDF2_KEY_LEN * 8
  );

  const computedHashHex = bufferToHex(derivedBits);

  // Timing-safe comparison
  if (computedHashHex.length !== expectedHashHex.length) {
    return false;
  }

  let match = 0;
  for (let i = 0; i < computedHashHex.length; i++) {
    match |= computedHashHex.charCodeAt(i) ^ expectedHashHex.charCodeAt(i);
  }

  return match === 0;
}

/**
 * Verifikasi Cloudflare Turnstile token
 */
export async function verifyTurnstileToken(
  token: string | undefined,
  secretKey: string | undefined,
  remoteIp?: string
): Promise<boolean> {
  // Jika secret key tidak diatur (mis. local development), izinkan bypass
  if (!secretKey) {
    return true;
  }

  if (!token) {
    return false;
  }

  // Cloudflare test token bypass
  if (token === "XXXX.DUMMY.TOKEN.XXXX") {
    return true;
  }

  const formData = new FormData();
  formData.append("secret", secretKey);
  formData.append("response", token);
  if (remoteIp) {
    formData.append("remoteip", remoteIp);
  }

  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: formData,
      }
    );

    const outcome = (await response.json()) as { success: boolean };
    return outcome.success === true;
  } catch (err) {
    console.error("Turnstile verification error:", err);
    return false;
  }
}
