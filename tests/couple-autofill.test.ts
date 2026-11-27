import { describe, it, expect } from "vitest";
import { deriveCoupleSlug, deriveNickname } from "../src/lib/couple-autofill";

describe("couple-autofill helpers", () => {
  it("extracts clean first-word nickname from full names with titles or punctuation", () => {
    expect(deriveNickname("Lidia Tri Wulansari")).toBe("Lidia");
    expect(deriveNickname("  Andy Wijaya, S.T. ")).toBe("Andy");
    expect(deriveNickname("Dr. Siti Aminah")).toBe("Siti");
    expect(deriveNickname("Hj. Rina")).toBe("Rina");
    expect(deriveNickname("")).toBe("");
    expect(deriveNickname("   ")).toBe("");
  });

  it("derives valid bride-first slug only when both nicknames produce a valid slug", () => {
    expect(deriveCoupleSlug("Lidia", "Andy")).toBe("lidia-andy");
    expect(deriveCoupleSlug("Siti Aisyah", "Budi")).toBe("siti-aisyah-budi");
    expect(deriveCoupleSlug("Lidia", "")).toBe("");
    expect(deriveCoupleSlug("", "Andy")).toBe("");
    expect(deriveCoupleSlug("A", "B")).toBe("a-b"); // 3 chars valid
  });
});
