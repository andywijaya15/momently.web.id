import { describe, it, expect } from "vitest";
import { createDbClient, initSchema, getInvitationBundleBySlug } from "../src/db/client";
import { seedDemoData } from "../src/db/seed";

describe("Turso DB schema and demo seed", () => {
  it("initializes all 9 tables and seeds the raka-nadya demo invitation", async () => {
    const db = createDbClient({ TURSO_DATABASE_URL: "file::memory:" });
    await initSchema(db);
    const seeded = await seedDemoData(db);
    expect(seeded.slug).toBe("raka-nadya");

    const bundle = await getInvitationBundleBySlug(db, "raka-nadya");
    expect(bundle).not.toBeNull();
    expect(bundle!.invitation.groom_nickname).toBe("Raka");
    expect(bundle!.invitation.bride_nickname).toBe("Nadya");
    expect(bundle!.invitation.venue_bg).toBe("venue_pendopo_courtyard");
    expect(bundle!.events.length).toBeGreaterThanOrEqual(2);
    expect(bundle!.love_stories.length).toBeGreaterThanOrEqual(3);
    expect(bundle!.gift_accounts.length).toBeGreaterThanOrEqual(1);
    expect(bundle!.rsvps.length).toBeGreaterThanOrEqual(2);
  });
});
