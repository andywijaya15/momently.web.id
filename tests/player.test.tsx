// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { InvitationPlayer } from "../src/components/rpg/InvitationPlayer";
import { DEMO_BUNDLE } from "../src/db/seed";

describe("InvitationPlayer 6-Chapter Guided Story-Walk", () => {
  it("renders Cover overlay with guest name, opens Chapter 1 on click, navigates via 6-icon dock, and opens gift chest on copy", async () => {
    const onRsvp = vi.fn().mockResolvedValue(undefined);
    render(
      <InvitationPlayer
        bundle={DEMO_BUNDLE}
        guestName="Budi & Keluarga"
        onSubmitRsvp={onRsvp}
      />
    );

    // Cover screen shows guest name & Buka Undangan button
    expect(screen.getAllByText(/Budi & Keluarga/i).length).toBeGreaterThan(0);
    const openBtn = screen.getByRole("button", { name: /BUKA UNDANGAN/i });
    fireEvent.click(openBtn);

    // Chapter 1 (Mempelai) active
    expect(screen.getByText(/Raka Pratama/i)).toBeTruthy();
    expect(screen.getByText(/Nadya Kusuma/i)).toBeTruthy();

    // Jump to Chapter 2 (Acara) via Quick Icon Dock
    fireEvent.click(screen.getByRole("button", { name: /Acara/i }));
    expect(screen.getAllByText(/Buka Google Maps/i).length).toBeGreaterThan(0);

    // Jump to Chapter 6 (Amplop) and trigger chest open by copying bank account
    fireEvent.click(screen.getByRole("button", { name: /Amplop/i }));
    const copyBtn = screen.getAllByRole("button", { name: /Salin Rekening/i })[0];
    fireEvent.click(copyBtn);
    expect(screen.getByText(/Tersalin!/i)).toBeTruthy();
  });
});
