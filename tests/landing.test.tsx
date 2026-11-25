// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { WorldScene } from "../src/components/landing/WorldScene";
import { RpgDialogBox } from "../src/components/landing/RpgDialogBox";

describe("Landing WorldScene and RpgDialogBox", () => {
  const origMatchMedia = window.matchMedia;

  afterEach(() => {
    cleanup();
    window.matchMedia = origMatchMedia;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders WorldScene with background-image on 6:5 stage from venue asset and 3 world-sprite images", () => {
    const { container } = render(
      <WorldScene
        venue="venue_beach_ceremony"
        attire="adat"
        pet="pet_bunny_ringbearer"
      >
        <div>Hero Content</div>
      </WorldScene>
    );
    const section = container.querySelector(".world-scene") as HTMLElement | null;
    const stage = container.querySelector(".world-scene-stage") as HTMLElement | null;
    expect(section).not.toBeNull();
    expect(stage).not.toBeNull();
    expect(section?.getAttribute("data-venue")).toBe("venue_beach_ceremony");
    expect(stage?.style.backgroundImage).toContain("venue_beach_ceremony.png");
    const sprites = stage?.querySelectorAll("img.world-sprite");
    expect(sprites?.length).toBe(3);
  });

  it("renders full text immediately in RpgDialogBox when prefers-reduced-motion is enabled", () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const text = "Buat undangan pernikahan pixel-art kalian";
    const { container } = render(
      <RpgDialogBox speaker="Momently" text={text} />
    );
    const typed = container.querySelector(".rpg-dialog-typed");
    expect(typed?.textContent).toBe(text);
  });

  it("exposes full text to screen readers via .sr-only immediately while typewriter is still typing", () => {
    vi.useFakeTimers();
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const text = "Buat undangan pernikahan pixel-art kalian";
    const { container } = render(
      <RpgDialogBox speaker="Momently" text={text} speedMs={30} />
    );
    const srOnly = container.querySelector(".sr-only");
    const typed = container.querySelector(".rpg-dialog-typed");
    expect(srOnly?.textContent).toBe(text);
    expect((typed?.textContent || "").length).toBeLessThan(text.length);
  });
});
