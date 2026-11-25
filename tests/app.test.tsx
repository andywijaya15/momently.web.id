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

  it("renders interactive RPG live preview switcher on LandingPage", () => {
    render(<LandingPage onNavigate={() => {}} />);
    expect(screen.getAllByText(/Undangan Pernikahan RPG 2.5D/i).length).toBeGreaterThan(0);
    const adatBtn = screen.getByRole("button", { name: /Adat Jawa/i });
    fireEvent.click(adatBtn);
    expect(screen.getAllByText(/Raka & Nadya/i).length).toBeGreaterThan(0);
  });
});
