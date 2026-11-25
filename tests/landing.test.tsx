// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, act, cleanup } from "@testing-library/react";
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
  const origMatchMedia = window.matchMedia;

  afterEach(() => {
    cleanup();
    window.IntersectionObserver = origIO;
    window.matchMedia = origMatchMedia;
    vi.useRealTimers();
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
  });

  it("tracks intersection ratios across partial IntersectionObserver batches without flipping prematurely", () => {
    let ioCallback: ((entries: Array<{ target: Element; isIntersecting: boolean; intersectionRatio: number }>) => void) | null = null;
    const observed: Element[] = [];
    window.IntersectionObserver = vi.fn().mockImplementation((cb) => {
      ioCallback = cb;
      return {
        observe: (el: Element) => observed.push(el),
        disconnect: vi.fn(),
      };
    }) as unknown as typeof IntersectionObserver;

    render(<SceneProbe />);
    expect(observed.length).toBe(3);

    // Batch 1: Scene 0 is 0.8 visible
    act(() => {
      ioCallback?.([
        { target: observed[0], isIntersecting: true, intersectionRatio: 0.8 },
      ]);
    });
    expect(screen.getByTestId("active-idx").textContent).toBe("0");

    // Batch 2 (partial): Scene 1 enters at 0.35 while Scene 0 is still at 0.8 -> must remain 0
    act(() => {
      ioCallback?.([
        { target: observed[1], isIntersecting: true, intersectionRatio: 0.35 },
      ]);
    });
    expect(screen.getByTestId("active-idx").textContent).toBe("0");

    // Batch 3 (partial): Scene 1 reaches 0.75 while Scene 0 drops to 0.25 -> flips to 1
    act(() => {
      ioCallback?.([
        { target: observed[0], isIntersecting: true, intersectionRatio: 0.25 },
        { target: observed[1], isIntersecting: true, intersectionRatio: 0.75 },
      ]);
    });
    expect(screen.getByTestId("active-idx").textContent).toBe("1");
  });
});
