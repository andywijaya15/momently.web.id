// @vitest-environment jsdom
import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { resolveRoute } from "../src/App";
import { LandingPage } from "../src/pages/LandingPage";
import { buildPublicInvitationUrl } from "../src/pages/DashboardPage";

describe("Host & Path Router and Interactive Landing Page", () => {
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

  it("renders interactive RPG world LandingPage with h1 headline, CTA navigation, and venue thumbnail card picker", () => {
    let navTarget = "";
    render(
      <LandingPage
        onNavigate={(p) => {
          navTarget = p;
        }}
      />
    );
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toMatch(/bisa dijelajahi/i);

    const demoBtns = screen.getAllByRole("button", { name: /Lihat Demo/i });
    fireEvent.click(demoBtns[0]);
    expect(navTarget).toBe("/u/raka-nadya");

    const beachBtn = screen.getByRole("button", { name: /Tepi Pantai Tropis/i });
    const playerShell = document.querySelector(".rpg-player-shell");
    expect(playerShell?.getAttribute("data-venue")).toBe("venue_pendopo_courtyard");
    fireEvent.click(beachBtn);
    expect(beachBtn.getAttribute("aria-pressed")).toBe("true");
    expect(playerShell?.getAttribute("data-venue")).toBe("venue_beach_ceremony");
    expect(screen.getAllByText(/Raka & Nadya/i).length).toBeGreaterThan(0);
  });
});
