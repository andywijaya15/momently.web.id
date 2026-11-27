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

  it("persists child arrays on POST /api/invitations without PK collision from demo IDs, sanitizes javascript: URLs, and hides guests PII on public endpoint", async () => {
    const reg = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "couple@test.id", password: "password123", name: "Couple" }),
    });
    const cookie = reg.headers.get("set-cookie")!;

    const createRes = await app.request("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        slug: "dharma-sari",
        status: "published",
        groom_name: "Dharma",
        groom_nickname: "Dharma",
        bride_name: "Sari",
        bride_nickname: "Sari",
        wedding_date: "2026-12-20",
        livestream_url: "javascript:alert(1)",
        events: [
          {
            id: "evt-demo-1",
            type: "akad",
            title: "Akad Nikah",
            date: "Sabtu, 20 Des 2026",
            start_time: "08:00",
            end_time: "10:00",
            venue_name: "Pendopo Agung",
            venue_address: "Yogyakarta",
            map_url: "javascript:evil()",
          },
        ],
        love_stories: [
          {
            id: "sty-demo-1",
            year: "2022",
            title: "Pertemuan",
            description: "Bertemu di kampus",
            scene_bg: "venue_tea_garden",
          },
        ],
        gallery_photos: [
          {
            id: "gal-demo-1",
            url: "https://images.unsplash.com/photo-1519741497674-611481863552",
            caption: "Prewedding",
          },
        ],
        gift_accounts: [
          {
            id: "gift-demo-1",
            bank_name: "BCA",
            account_number: "99887766",
            account_holder: "Dharma",
            qris_url: "data:text/html,<script>alert(1)</script>",
          },
        ],
        guests: [
          {
            id: "gst-demo-1",
            name: "Bapak Santoso",
            phone: "628123456789",
            group_name: "VIP",
            guest_code: "VIP-01",
          },
        ],
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.invitation.status).toBe("published");
    expect(created.invitation.livestream_url).toBe("");
    expect(created.events[0].map_url).toBe("");
    expect(created.events[0].id).not.toBe("evt-demo-1");
    expect(created.love_stories.length).toBe(1);
    expect(created.gallery_photos.length).toBe(1);
    expect(created.gift_accounts.length).toBe(1);
    expect(created.gift_accounts[0].qris_url).toBeNull();
    expect(created.guests.length).toBe(1);

    // Public endpoint must return 200 (since status="published") AND omit private guests list & user_id
    const pubRes = await app.request("/api/public/invitations/dharma-sari");
    expect(pubRes.status).toBe(200);
    const pubData = await pubRes.json();
    expect(pubData.guests).toEqual([]);
    expect(pubData.invitation.user_id).toBe("");
  });

  it("persists empty end_time as empty string and keeps empty love_stories and gift_accounts arrays", async () => {
    const reg = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "blankend@test.id", password: "password123", name: "Blank End" }),
    });
    const cookie = reg.headers.get("set-cookie")!;

    const createRes = await app.request("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        slug: "lidia-andy",
        groom_name: "Andy Wijaya",
        groom_nickname: "Andy",
        bride_name: "Lidia Wulansari",
        bride_nickname: "Lidia",
        wedding_date: "2026-12-20",
        events: [
          {
            title: "Akad Nikah",
            event_date: "2026-12-20",
            start_time: "08:00 WIB",
            end_time: "",
            venue_name: "Masjid Agung",
            address: "Jakarta",
          },
        ],
        love_stories: [],
        gift_accounts: [],
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.events).toHaveLength(1);
    expect(created.events[0].end_time).toBe("");
    expect(created.love_stories).toEqual([]);
    expect(created.gift_accounts).toEqual([]);
  });

  it("preserves intentionally blank strings on POST /api/invitations and uses defaults only when fields are omitted", async () => {
    const reg = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "blankall@test.id", password: "password123", name: "Blank All" }),
    });
    const cookie = reg.headers.get("set-cookie")!;

    const blankRes = await app.request("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        slug: "blank-fields",
        groom_name: "",
        groom_nickname: "",
        bride_name: "",
        bride_nickname: "",
        opening_quote: "",
        dress_code: "",
        wedding_date: "2026-12-20",
        events: [
          {
            title: "",
            event_date: "2026-12-20",
            start_time: "",
            end_time: "",
            venue_name: "",
            address: "",
          },
        ],
      }),
    });
    expect(blankRes.status).toBe(201);
    const blankBundle = await blankRes.json();
    expect(blankBundle.invitation.groom_name).toBe("");
    expect(blankBundle.invitation.groom_nickname).toBe("");
    expect(blankBundle.invitation.bride_name).toBe("");
    expect(blankBundle.invitation.bride_nickname).toBe("");
    expect(blankBundle.invitation.opening_quote).toBe("");
    expect(blankBundle.invitation.dress_code).toBe("");
    expect(blankBundle.events).toHaveLength(1);
    expect(blankBundle.events[0].title).toBe("");
    expect(blankBundle.events[0].start_time).toBe("");
    expect(blankBundle.events[0].end_time).toBe("");
    expect(blankBundle.events[0].venue_name).toBe("");

    const defaultRes = await app.request("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        slug: "omitted-fields",
        events: [{}],
      }),
    });
    expect(defaultRes.status).toBe(201);
    const defaultBundle = await defaultRes.json();
    expect(defaultBundle.invitation.groom_name).toBe("Mempelai Pria");
    expect(defaultBundle.invitation.groom_nickname).toBe("Pria");
    expect(defaultBundle.invitation.bride_name).toBe("Mempelai Wanita");
    expect(defaultBundle.invitation.bride_nickname).toBe("Wanita");
    expect(defaultBundle.invitation.opening_quote).toBe(
      "Dengan memohon rahmat Tuhan Yang Maha Esa, kami mengundang Anda hadir di hari bahagia kami."
    );
    expect(defaultBundle.invitation.dress_code).toBe("Batik / Formal");
    expect(defaultBundle.events).toHaveLength(1);
    expect(defaultBundle.events[0].title).toBe("Acara");
    expect(defaultBundle.events[0].start_time).toBe("09:00 WIB");
    expect(defaultBundle.events[0].end_time).toBe("11:00 WIB");
    expect(defaultBundle.events[0].venue_name).toBe("Lokasi Acara");
  });

  it("enforces rate limiting (429) on public RSVP endpoint", async () => {
    let lastStatus = 201;
    for (let i = 0; i < 8; i++) {
      const res = await app.request("/api/public/invitations/raka-nadya/rsvp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": "203.0.113.77",
        },
        body: JSON.stringify({
          guest_name: `Tamu ${i}`,
          attendance: "hadir",
          pax: 1,
          message: "Selamat!",
        }),
      });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});
