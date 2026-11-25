// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { WorldScene } from "../src/components/landing/WorldScene";
import { useActiveScene } from "../src/components/landing/useActiveScene";
import { RpgDialogBox } from "../src/components/landing/RpgDialogBox";

const SceneProbe: React.FC = () => {
  const { activeIndex, registerScene } = useActiveScene(3);
  return (
    <div>
      <span data-testid="active-idx">{activeIndex}</span>
      <div ref={registerScene(0)}>Scene 0</div>
      <div ref={registerScene(1)}>Scene 1</div>
      <div ref={registerScene(2)}>Scene 2</div>
    </div>
  );
};

describe("Landing WorldScene and useActiveScene", () => {
  const origIO = window.IntersectionObserver;

  afterEach(() => {
    window.IntersectionObserver = origIO;
    vi.restoreAllMocks();
  });

  it("renders WorldScene with background-image from venue asset and 3 world-sprite images", () => {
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
    expect(section).not.toBeNull();
    expect(section?.getAttribute("data-venue")).toBe("venue_beach_ceremony");
    expect(section?.style.backgroundImage).toContain("venue_beach_ceremony.png");
    const sprites = container.querySelectorAll("img.world-sprite");
    expect(sprites.length).toBe(3);
  });

  it("falls back cleanly to activeIndex 0 when IntersectionObserver is undefined", () => {
    // @ts-expect-error simulating older browser / jsdom without IntersectionObserver
    delete window.IntersectionObserver;
    render(<SceneProbe />);
    expect(screen.getByTestId("active-idx").textContent).toBe("0");
  });

  it("renders full text immediately in RpgDialogBox when prefers-reduced-motion is enabled", () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const text = "Undangan pernikahan yang bisa dijelajahi tamu.";
    const { container } = render(
      <RpgDialogBox speaker="MOMENTLY" text={text} />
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
    const text = "Undangan pernikahan yang bisa dijelajahi tamu.";
    const { container } = render(
      <RpgDialogBox speaker="MOMENTLY" text={text} speedMs={30} />
    );
    const srOnly = container.querySelector(".sr-only");
    const typed = container.querySelector(".rpg-dialog-typed");
    expect(srOnly?.textContent).toBe(text);
    expect((typed?.textContent || "").length).toBeLessThan(text.length);
    vi.useRealTimers();
  });
});
