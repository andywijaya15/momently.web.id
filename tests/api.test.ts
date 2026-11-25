import { describe, it, expect, beforeEach } from "vitest";
import { createDbClient, initSchema } from "../src/db/client";
import { seedDemoData } from "../src/db/seed";
import { createApiApp } from "../src/server/api";

describe("Hono API & Review Focus security checks", () => {
  let app: ReturnType<typeof createApiApp>;

  beforeEach(async () => {
    const db = createDbClient({ TURSO_DATABASE_URL: "file::memory:" });
    await initSchema(db);
    await seedDemoData(db);
    app = createApiApp(db);
  });

  it("rejects reserved or invalid slugs (400) and duplicate slugs (409)", async () => {
    const reg = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@test.id", password: "password123", name: "User A" }),
    });
    expect(reg.status).toBe(201);
    const cookie = reg.headers.get("set-cookie")!;

    const resReserved = await app.request("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        slug: "dashboard",
        groom_name: "A",
        groom_nickname: "A",
        bride_name: "B",
        bride_nickname: "B",
        wedding_date: "2026-12-01",
      }),
    });
    expect(resReserved.status).toBe(400);

    const resDup = await app.request("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        slug: "raka-nadya",
        groom_name: "A",
        groom_nickname: "A",
        bride_name: "B",
        bride_nickname: "B",
        wedding_date: "2026-12-01",
      }),
    });
    expect(resDup.status).toBe(409);
  });

  it("normalizes unknown asset presets to safe defaults and blocks cross-user edits (403) and unauthenticated draft access (404)", async () => {
    const regA = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@test.id", password: "password123", name: "User A" }),
    });
    const cookieA = regA.headers.get("set-cookie")!;

    const createRes = await app.request("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({
        slug: "bima-citra",
        groom_name: "Bima",
        groom_nickname: "Bima",
        bride_name: "Citra",
        bride_nickname: "Citra",
        wedding_date: "2026-12-12",
        venue_bg: "unknown_hacked_bg",
        attire_style: "invalid_style",
        companion_pet: "pikachu_copyright",
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.invitation.venue_bg).toBe("venue_pendopo_courtyard");
    expect(created.invitation.attire_style).toBe("adat");
    expect(created.invitation.companion_pet).toBe("pet_bunny_ringbearer");

    // Draft is hidden from public (404), but visible to owner with ?preview=1 (200)
    const pubDraft = await app.request("/api/public/invitations/bima-citra");
    expect(pubDraft.status).toBe(404);
    const ownerPreview = await app.request("/api/public/invitations/bima-citra?preview=1", {
      headers: { Cookie: cookieA },
    });
    expect(ownerPreview.status).toBe(200);

    // User B cannot modify User A's invitation (403)
    const regB = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "b@test.id", password: "password123", name: "User B" }),
    });
    const cookieB = regB.headers.get("set-cookie")!;
    const hijack = await app.request(`/api/invitations/${created.invitation.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookieB },
      body: JSON.stringify({ groom_nickname: "Hacked" }),
    });
    expect(hijack.status).toBe(403);
  });

  it("accepts public RSVP submissions on published invitations and sanitizes avatar_key", async () => {
    const rsvpRes = await app.request("/api/public/invitations/raka-nadya/rsvp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        guest_name: "Budi <script>alert(1)</script>",
        attendance: "hadir",
        pax: 2,
        message: "Selamat berbahagia!",
        avatar_key: "non_existent_sprite",
      }),
    });
    expect(rsvpRes.status).toBe(201);
    const body = await rsvpRes.json();
    expect(body.rsvp.avatar_key).toBe("guest_man_batik");
    expect(body.rsvp.guest_name).not.toContain("<script>");
  });
});
