// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, within, cleanup } from "@testing-library/react";
import { resolveRoute } from "../src/App";
import { LandingPage } from "../src/pages/LandingPage";
import { buildPublicInvitationUrl } from "../src/pages/DashboardPage";

describe("Host & Path Router and Interactive Landing Page", () => {
  afterEach(() => {
    cleanup();
  });

  it("routes momently.web.id to landing, app.momently.web.id to dashboard, and {slug}.momently.web.id or /u/:slug to invitation", () => {
    expect(resolveRoute("momently.web.id", "/")).toEqual({ page: "landing" });
    expect(resolveRoute("app.momently.web.id", "/")).toEqual({ page: "dashboard" });
    expect(resolveRoute("app.momently.web.id", "/u/raka-nadya")).toEqual({
      page: "invitation",
      slug: "raka-nadya",
    });
    expect(resolveRoute("raka-nadya.momently.web.id", "/")).toEqual({
      page: "invitation",
      slug: "raka-nadya",
    });
    expect(resolveRoute("localhost", "/u/bima-citra")).toEqual({
      page: "invitation",
      slug: "bima-citra",
    });
    expect(resolveRoute("localhost", "/dashboard")).toEqual({ page: "dashboard" });
    expect(
      buildPublicInvitationUrl("bima-citra", "Budi", "app.momently.web.id", "https://app.momently.web.id")
    ).toBe("https://bima-citra.momently.web.id?to=Budi");
    expect(
      buildPublicInvitationUrl("bima-citra", "Budi", "localhost", "http://localhost:5173")
    ).toBe("http://localhost:5173/u/bima-citra?to=Budi");
  });

  it("renders interactive hero LandingPage with H1 headline, 3 venue switcher buttons, and hero CTAs", () => {
    const onNavigate = vi.fn();
    const { container } = render(<LandingPage onNavigate={onNavigate} />);

    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0].textContent).toBe("Buat undangan pernikahan pixel-art kalian");

    const scenes = container.querySelectorAll(".world-scene");
    expect(scenes).toHaveLength(1);
    const heroScene = scenes[0] as HTMLElement;
    expect(heroScene.getAttribute("data-venue")).toBe("venue_moonlit_lake_dock");

    const pickerGroup = screen.getByRole("group", { name: "Coba latar" });
    expect(pickerGroup.id).toBe("coba");
    const pickerButtons = within(pickerGroup).getAllByRole("button");
    expect(pickerButtons.map((b) => b.textContent?.trim())).toEqual([
      "Danau",
      "Pendopo",
      "Pantai",
    ]);

    const danauBtn = within(pickerGroup).getByRole("button", { name: "Danau" });
    const pendopoBtn = within(pickerGroup).getByRole("button", { name: "Pendopo" });
    const pantaiBtn = within(pickerGroup).getByRole("button", { name: "Pantai" });

    const assertSelected = (activeBtn: HTMLElement, expectedVenue: string) => {
      expect(heroScene.getAttribute("data-venue")).toBe(expectedVenue);
      const pressed = pickerButtons.filter(
        (b) => b.getAttribute("aria-pressed") === "true"
      );
      expect(pressed).toHaveLength(1);
      expect(pressed[0]).toBe(activeBtn);
      expect(onNavigate).not.toHaveBeenCalled();
    };

    // Initial state: Danau
    assertSelected(danauBtn, "venue_moonlit_lake_dock");

    // Sequence: Danau -> Pantai -> Pendopo -> Danau
    fireEvent.click(pantaiBtn);
    assertSelected(pantaiBtn, "venue_beach_ceremony");

    fireEvent.click(pendopoBtn);
    assertSelected(pendopoBtn, "venue_pendopo_courtyard");

    fireEvent.click(danauBtn);
    assertSelected(danauBtn, "venue_moonlit_lake_dock");

    // Hero CTAs scoped within hero
    const heroUtils = within(heroScene);
    fireEvent.click(heroUtils.getByRole("button", { name: "Buat Undangan" }));
    expect(onNavigate).toHaveBeenNthCalledWith(1, "/dashboard");

    fireEvent.click(heroUtils.getByRole("button", { name: "Lihat Demo" }));
    expect(onNavigate).toHaveBeenNthCalledWith(2, "/u/raka-nadya");

    expect(container.querySelector(".rpg-player-shell")).toBeNull();
  });

  it("renders benefits section with H2, 3 benefits, CTA to dashboard, and footer", () => {
    const onNavigate = vi.fn();
    const { container } = render(<LandingPage onNavigate={onNavigate} />);

    expect(container.querySelectorAll("main")).toHaveLength(1);

    const benefitsHeading = screen.getByRole("heading", {
      level: 2,
      name: "Yang bisa dilakukan tamu",
    });
    const benefitsSection = benefitsHeading.closest("section");
    expect(benefitsSection).not.toBeNull();

    const sectionUtils = within(benefitsSection as HTMLElement);
    expect(
      sectionUtils.getByRole("heading", { level: 3, name: "Jadwal dan lokasi" })
    ).toBeTruthy();
    expect(
      sectionUtils.getByText("Lihat waktu acara dan buka lokasinya di Google Maps.")
    ).toBeTruthy();
    expect(
      sectionUtils.getByRole("heading", { level: 3, name: "Konfirmasi hadir" })
    ).toBeTruthy();
    expect(
      sectionUtils.getByText("Kirim kabar kehadiran lewat undangan.")
    ).toBeTruthy();
    expect(
      sectionUtils.getByRole("heading", { level: 3, name: "Buku tamu" })
    ).toBeTruthy();
    expect(
      sectionUtils.getByText("Tinggalkan ucapan dan doa untuk pasangan.")
    ).toBeTruthy();

    fireEvent.click(sectionUtils.getByRole("button", { name: "Buat Undangan" }));
    expect(onNavigate).toHaveBeenCalledWith("/dashboard");

    const footer = screen.getByRole("contentinfo");
    expect(footer.textContent).toMatch(/Momently/i);
  });
});
