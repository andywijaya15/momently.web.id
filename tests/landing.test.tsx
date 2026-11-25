// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { WorldScene } from "../src/components/landing/WorldScene";
import { useActiveScene } from "../src/components/landing/useActiveScene";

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
});
