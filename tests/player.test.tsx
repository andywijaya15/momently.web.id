// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { InvitationPlayer } from "../src/components/rpg/InvitationPlayer";
import { DEMO_BUNDLE } from "../src/db/seed";
import type { InvitationBundle } from "../src/types";

describe("InvitationPlayer Public Fullscreen Stage, Modal, Gallery & Compact Preview", () => {
  beforeEach(() => {
    if (typeof HTMLDialogElement !== "undefined") {
      HTMLDialogElement.prototype.showModal = function showModal() {
        this.setAttribute("open", "");
      };
      HTMLDialogElement.prototype.close = function close() {
        this.removeAttribute("open");
      };
    }
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("opens from cover to stage without modal, opens all 6 side menus in modal, and cycles chapters", () => {
    const { container } = render(
      <InvitationPlayer bundle={DEMO_BUNDLE} guestName="Budi & Keluarga" />
    );

    expect(screen.getAllByText(/Budi & Keluarga/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { level: 1, name: "Nadya & Raka" })).toBeTruthy();
    expect(screen.getByText("Undangan pernikahan")).toBeTruthy();
    expect(screen.getByText("20 Desember 2026")).toBeTruthy();
    expect(screen.queryByText(/WEDDING INVITATION QUEST/i)).toBeNull();
    // Side nav inactive before opening cover
    expect(screen.queryByRole("navigation", { name: "Menu Detail Undangan" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /BUKA UNDANGAN/i }));

    // Stage is open, modal is NOT open yet
    const dialog = container.querySelector("dialog.rpg-detail-dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(false);

    // Lanjut babak cycles 1 -> 2 -> ... -> 6 -> 1 without opening modal
    const nextBtn = screen.getByRole("button", { name: /Lanjut babak/i });
    fireEvent.click(nextBtn);
    expect(screen.getByText(/Rangkaian acara dilaksanakan pada 20 Desember 2026/i)).toBeTruthy();
    expect(dialog.open).toBe(false);
    for (let i = 0; i < 5; i++) fireEvent.click(nextBtn);
    expect(screen.getByText(/mari sambut kedua mempelai/i)).toBeTruthy();

    // Test all 6 side menu buttons
    const sideCases: Array<[string, RegExp]> = [
      ["Mempelai", /Raka Pratama/i],
      ["Acara", /Buka Google Maps/i],
      ["Kisah", /Pertemuan Pertama/i],
      ["Galeri", /Sesi Prewedding/i],
      ["RSVP", /Kirim RSVP/i],
      ["Amplop", /Salin Rekening/i],
    ];
    for (const [btnName, expectedText] of sideCases) {
      const btn = screen.getByRole("button", { name: btnName });
      fireEvent.click(btn);
      expect(dialog.open).toBe(true);
      expect(within(dialog).getAllByText(expectedText).length).toBeGreaterThan(0);
      if (btnName === "Mempelai") {
        const headings = within(dialog).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
        expect(headings).toEqual(["Nadya Kusuma, S.Ds.", "Raka Pratama, S.T."]);
      }

      if (btnName === "Acara") {
        // Public dialog avoids redundant BABAK / Rangkaian Acara headings
        expect(within(dialog).queryByText(/BABAK II/i)).toBeNull();
        expect(within(dialog).queryByText("Rangkaian Acara")).toBeNull();
        expect(within(dialog).getAllByText(/20 Desember 2026/).length).toBeGreaterThan(0);
      }

      if (btnName === "Amplop") {
        fireEvent.click(within(dialog).getAllByRole("button", { name: /Salin Rekening/i })[0]);
        expect(within(dialog).getByText(/Tersalin!/i)).toBeTruthy();
      }

      fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
      expect(dialog.open).toBe(false);
    }
  });

  it("handles Gallery IDs, boundaries, two-level Escape, broken images, and empty album", () => {
    const duplicateUrlBundle: InvitationBundle = {
      ...DEMO_BUNDLE,
      gallery_photos: [
        { id: "p-1", invitation_id: "inv-1", url: "/assets/backgrounds/venue_art_deco_ballroom.png", caption: "Foto Pertama", sort_order: 0 },
        { id: "p-2", invitation_id: "inv-1", url: "/assets/backgrounds/venue_art_deco_ballroom.png", caption: "Foto Kedua (URL Sama)", sort_order: 1 },
        { id: "p-3", invitation_id: "inv-1", url: "/broken-image.png", caption: "", sort_order: 2 },
      ],
    };

    const { container, rerender } = render(
      <InvitationPlayer bundle={duplicateUrlBundle} guestName="Budi" />
    );
    fireEvent.click(screen.getByRole("button", { name: /BUKA UNDANGAN/i }));
    fireEvent.click(screen.getByRole("button", { name: "Galeri" }));

    const dialog = container.querySelector("dialog.rpg-detail-dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(true);

    // Click second photo (same URL as first, distinguished by ID)
    fireEvent.click(within(dialog).getByRole("button", { name: /Foto Kedua \(URL Sama\)/i }));
    expect(within(dialog).getByText("2 dari 3")).toBeTruthy();
    expect(within(dialog).getByRole("heading", { name: "Foto Kedua (URL Sama)" })).toBeTruthy();

    // Navigate to first photo -> Sebelumnya disabled
    fireEvent.click(within(dialog).getByRole("button", { name: /Sebelumnya/i }));
    expect(within(dialog).getByText("1 dari 3")).toBeTruthy();
    expect((within(dialog).getByRole("button", { name: /Sebelumnya/i }) as HTMLButtonElement).disabled).toBe(true);

    // Navigate to 3rd photo (no caption -> accessible fallback "Foto 3 dari 3", Berikutnya disabled)
    fireEvent.click(within(dialog).getByRole("button", { name: /Berikutnya/i }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Berikutnya/i }));
    expect(within(dialog).getByText("3 dari 3")).toBeTruthy();
    expect(within(dialog).getByRole("heading", { name: "Foto 3 dari 3" })).toBeTruthy();
    expect((within(dialog).getByRole("button", { name: /Berikutnya/i }) as HTMLButtonElement).disabled).toBe(true);

    // Simulate broken image error -> still able to go back to gallery
    const bigImg = within(dialog).getByRole("img", { name: "Foto 3 dari 3" });
    fireEvent.error(bigImg);
    expect(within(dialog).getByText(/Foto tidak dapat dimuat/i)).toBeTruthy();

    // Escape from photo returns to grid (modal remains open) and restores focus to thumbnail
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(dialog.open).toBe(true);
    const thumb3 = within(dialog).getByRole("button", { name: /Foto 3 dari 3/i });
    expect(thumb3).toBeTruthy();
    expect(document.activeElement).toBe(thumb3);

    // Escape from grid closes modal
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(dialog.open).toBe(false);

    // Empty album + single-photo album check
    const emptyBundle: InvitationBundle = { ...DEMO_BUNDLE, gallery_photos: [] };
    rerender(<InvitationPlayer bundle={emptyBundle} guestName="Budi" />);
    fireEvent.click(screen.getByRole("button", { name: "Galeri" }));
    expect(within(dialog).getByText(/Belum ada foto/i)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
    expect(dialog.open).toBe(false);

    const singleBundle: InvitationBundle = {
      ...DEMO_BUNDLE,
      gallery_photos: [DEMO_BUNDLE.gallery_photos[0]],
    };
    rerender(<InvitationPlayer bundle={singleBundle} guestName="Budi" />);
    fireEvent.click(screen.getByRole("button", { name: "Galeri" }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Sesi Prewedding/i }));
    expect(within(dialog).queryByRole("button", { name: /Sebelumnya/i })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: /Berikutnya/i })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
    expect(dialog.open).toBe(false);
  });

  it("preserves RSVP draft across modal close, prevents double submit, and shows error/success", async () => {
    let resolveReq: () => void = () => {};
    const onRsvp = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((res) => {
            resolveReq = res;
          })
      )
      .mockRejectedValueOnce(new Error("Server sibuk"));

    const { container } = render(
      <InvitationPlayer bundle={DEMO_BUNDLE} guestName="Budi" onSubmitRsvp={onRsvp} />
    );
    fireEvent.click(screen.getByRole("button", { name: /BUKA UNDANGAN/i }));
    fireEvent.click(screen.getByRole("button", { name: "RSVP" }));

    const dialog = container.querySelector("dialog.rpg-detail-dialog") as HTMLDialogElement;
    const textarea = within(dialog).getByPlaceholderText(/Tulis ucapan/i) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "Selamat menempuh hidup baru!" } });

    // Close and reopen -> draft persists
    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
    fireEvent.click(screen.getByRole("button", { name: "RSVP" }));
    expect(
      (within(dialog).getByPlaceholderText(/Tulis ucapan/i) as HTMLTextAreaElement).value
    ).toBe("Selamat menempuh hidup baru!");

    // Submit twice while pending -> only 1 request sent
    const submitBtn = within(dialog).getByRole("button", { name: /Kirim RSVP/i }) as HTMLButtonElement;
    fireEvent.click(submitBtn);
    expect(submitBtn.disabled).toBe(true);
    fireEvent.click(submitBtn);
    expect(onRsvp).toHaveBeenCalledTimes(1);

    resolveReq();
    await waitFor(() => {
      expect(within(dialog).getByRole("status").textContent).toMatch(/berhasil dikirim/i);
    });

    // Second submit triggers error state
    fireEvent.change(within(dialog).getByPlaceholderText(/Tulis ucapan/i), {
      target: { value: "Doa terbaik" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: /Kirim RSVP/i }));
    await waitFor(() => {
      expect(within(dialog).getByRole("alert").textContent).toMatch(/Server sibuk/i);
    });
  });

  it("keeps compact editor preview bounded, keeps section headings outside dialog, formats calendar date, and handles long guest names", () => {
    const longGuest = "Bapak Andi Wijaya & Ibu Ratna Sari beserta keluarga besar";
    const { container } = render(
      <InvitationPlayer bundle={DEMO_BUNDLE} guestName={longGuest} compact />
    );
    const shell = container.querySelector(".rpg-player-shell.rpg-player-compact");
    expect(shell).not.toBeNull();
    expect(container.querySelector(".rpg-public-stage-shell")).toBeNull();
    expect(screen.getAllByText(new RegExp(longGuest, "i")).length).toBeGreaterThan(0);
    expect(screen.getByText("20 Desember 2026")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /BUKA UNDANGAN/i }));
    fireEvent.click(screen.getByRole("button", { name: "Acara" }));
    expect(screen.getByText("Rangkaian Acara")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Galeri/i }));
    fireEvent.click(screen.getByRole("button", { name: /Sesi Prewedding/i }));

    const dialog = container.querySelector("dialog.rpg-detail-dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(within(dialog).getByText("1 dari 4")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: /Kembali ke galeri/i }));
    expect(dialog.open).toBe(false);
  });

  it("hides empty optional chapters, skips them in Lanjut babak, and hides empty opening quote", () => {
    const minimalBundle: InvitationBundle = {
      ...DEMO_BUNDLE,
      invitation: {
        ...DEMO_BUNDLE.invitation,
        opening_quote: "",
      },
      events: [],
      love_stories: [],
      gift_accounts: [],
      gallery_photos: [],
    };

    const { container } = render(
      <InvitationPlayer bundle={minimalBundle} guestName="Budi" />
    );

    fireEvent.click(screen.getByRole("button", { name: /BUKA UNDANGAN/i }));

    expect(screen.queryByRole("button", { name: "Acara" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Kisah" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Amplop" })).toBeNull();

    expect(screen.getByRole("button", { name: "Mempelai" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Galeri" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "RSVP" })).toBeTruthy();

    const nextBtn = screen.getByRole("button", { name: /Lanjut babak/i });
    expect(screen.getByText("MC ACARA")).toBeTruthy();

    fireEvent.click(nextBtn);
    expect(screen.getByText("FOTOGRAFER & BARISTA")).toBeTruthy();

    fireEvent.click(nextBtn);
    expect(screen.getByText("MEJA BUKU TAMU")).toBeTruthy();

    fireEvent.click(nextBtn);
    expect(screen.getByText("MC ACARA")).toBeTruthy();

    const dialog = container.querySelector("dialog.rpg-detail-dialog") as HTMLDialogElement;
    fireEvent.click(screen.getByRole("button", { name: "Mempelai" }));
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector(".rpg-quote")).toBeNull();
  });

  it("uses clean fallback names when couple nicknames and full names are blank", () => {
    const blankNamesBundle: InvitationBundle = {
      ...DEMO_BUNDLE,
      invitation: {
        ...DEMO_BUNDLE.invitation,
        bride_nickname: "",
        groom_nickname: "",
        bride_name: "",
        groom_name: "",
      },
    };

    const { container } = render(
      <InvitationPlayer bundle={blankNamesBundle} guestName="Budi" />
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Mempelai Wanita & Mempelai Pria" })
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /BUKA UNDANGAN/i }));
    expect(
      screen.getByText(/Hadirin sekalian, mari sambut kedua mempelai: Mempelai Wanita & Mempelai Pria di pelaminan!/i)
    ).toBeTruthy();

    const dialog = container.querySelector("dialog.rpg-detail-dialog") as HTMLDialogElement;
    fireEvent.click(screen.getByRole("button", { name: "Mempelai" }));
    const headings = within(dialog)
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent);
    expect(headings).toEqual(["Mempelai Wanita", "Mempelai Pria"]);
  });

  it("opens Quest Map after Buka undangan, opens Jadwal Acara modal from Pendopo pin, restores focus on Tutup, and toggles Pelaminan / Peta Quest in public and compact modes", async () => {
    const { container, unmount } = render(
      <InvitationPlayer bundle={DEMO_BUNDLE} guestName="Budi & Keluarga" />
    );

    // Cover stays on venue scene before opening
    const shell = container.querySelector(".rpg-public-stage-shell") as HTMLElement;
    expect(shell.getAttribute("data-scene")).toBe("venue");
    expect(container.querySelector(".rpg-quest-map-layer")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /BUKA UNDANGAN/i }));

    // Switches to Quest Map after opening invitation
    expect(shell.getAttribute("data-scene")).toBe("map");
    const mapLayer = container.querySelector(".rpg-quest-map-layer") as HTMLElement;
    expect(mapLayer).not.toBeNull();
    expect(mapLayer.getAttribute("data-destination")).toBe("pendopo");
    expect(mapLayer.querySelector(".rpg-quest-map-banner")?.textContent).toBe("Quest Map");

    // Real RSVP wish bubble rendered from DEMO_BUNDLE.rsvps
    const wishBubble = mapLayer.querySelector(".rpg-map-wish-bubble") as HTMLElement;
    expect(wishBubble).not.toBeNull();
    expect(wishBubble.textContent).toMatch(/Selamat menempuh hidup baru/i);
    expect(wishBubble.textContent).toMatch(/Dimas & Anisa/i);

    // Pendopo event pin shows first event title + venue, opens Jadwal Acara & Lokasi modal, and restores focus on Tutup
    const pendopoPin = screen.getByRole("button", {
      name: /Akad Nikah & Panggih Adat/i,
    });
    expect(pendopoPin.textContent).toContain("Pendopo Agung Royal Ambarrukmo");
    fireEvent.click(pendopoPin);

    const dialog = container.querySelector("dialog.rpg-detail-dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(
      within(dialog).getByRole("heading", { level: 2, name: "Jadwal Acara & Lokasi" })
    ).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
    expect(dialog.open).toBe(false);
    await waitFor(() => {
      expect(document.activeElement).toBe(pendopoPin);
    });

    // Wishes & Gift pins update destination and open their modals
    fireEvent.click(screen.getByRole("button", { name: /Buku Tamu & Doa/i }));
    expect(dialog.open).toBe(true);
    expect(mapLayer.getAttribute("data-destination")).toBe("wishes");
    expect(
      within(dialog).getByRole("heading", { level: 2, name: "Buku Tamu & RSVP" })
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));

    fireEvent.click(screen.getByRole("button", { name: /Amplop & Kado/i }));
    expect(dialog.open).toBe(true);
    expect(mapLayer.getAttribute("data-destination")).toBe("gift");
    expect(
      within(dialog).getByRole("heading", { level: 2, name: "Amplop Digital & Kado" })
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));

    // Toggle scene between Pelaminan and Peta Quest in public mode
    fireEvent.click(screen.getByRole("button", { name: /Pelaminan/i }));
    expect(shell.getAttribute("data-scene")).toBe("venue");
    expect(container.querySelector(".rpg-quest-map-layer")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Peta Quest/i }));
    expect(shell.getAttribute("data-scene")).toBe("map");
    expect(container.querySelector(".rpg-quest-map-layer")).not.toBeNull();

    unmount();

    // Compact editor preview also opens Quest Map with 3:4 data-scene="map" and toggles cleanly
    const compactRender = render(
      <InvitationPlayer bundle={DEMO_BUNDLE} guestName="Sari" compact />
    );
    const viewport = compactRender.container.querySelector(
      ".rpg-stage-viewport"
    ) as HTMLElement;
    expect(viewport.getAttribute("data-scene")).toBe("venue");

    fireEvent.click(screen.getByRole("button", { name: /BUKA UNDANGAN/i }));
    expect(viewport.getAttribute("data-scene")).toBe("map");
    expect(compactRender.container.querySelector(".rpg-quest-map-layer")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Akad Nikah & Panggih Adat/i }));
    expect(screen.getByText("Rangkaian Acara")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Pelaminan/i }));
    expect(viewport.getAttribute("data-scene")).toBe("venue");
    expect(compactRender.container.querySelector(".rpg-quest-map-layer")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Peta Quest/i }));
    expect(viewport.getAttribute("data-scene")).toBe("map");
    expect(compactRender.container.querySelector(".rpg-quest-map-layer")).not.toBeNull();
  });

  it("hides Pendopo pin without events, hides Gift pin without gift_accounts, and renders zero fake wish bubbles when rsvps are empty", () => {
    const emptyQuestDataBundle: InvitationBundle = {
      ...DEMO_BUNDLE,
      events: [],
      gift_accounts: [],
      rsvps: [],
    };

    const { container } = render(
      <InvitationPlayer bundle={emptyQuestDataBundle} guestName="Budi" />
    );
    fireEvent.click(screen.getByRole("button", { name: /BUKA UNDANGAN/i }));

    const mapLayer = container.querySelector(".rpg-quest-map-layer") as HTMLElement;
    expect(mapLayer).not.toBeNull();
    expect(mapLayer.querySelector(".rpg-map-pin-pendopo")).toBeNull();
    expect(mapLayer.querySelector(".rpg-map-pin-gift")).toBeNull();
    expect(mapLayer.querySelector(".rpg-map-wish-bubble")).toBeNull();
    expect(screen.queryByRole("button", { name: /Amplop & Kado/i })).toBeNull();

    // Wishes pin remains available so guests can leave the first wish
    expect(screen.getByRole("button", { name: "Buku Tamu & Doa" })).toBeTruthy();
  });

  it("renders Yuvite-style LEVEL: MATRIMONY love-meter HUD, speaker portrait in RPG dialog, and A/B dialog choices", () => {
    const { container } = render(
      <InvitationPlayer bundle={DEMO_BUNDLE} guestName="Budi & Keluarga" />
    );
    fireEvent.click(screen.getByRole("button", { name: /Buka undangan/i }));

    // Top HUD shows LEVEL: MATRIMONY ribbon & love meter
    expect(screen.getByText(/LEVEL:\s*MATRIMONY/i)).toBeTruthy();
    expect(container.querySelector(".rpg-love-meter")).not.toBeNull();
    expect(container.querySelectorAll(".rpg-hud-portrait").length).toBe(2);

    // Bottom RPG dialog has speaker portrait frame and A / B quick choice buttons
    expect(container.querySelector(".rpg-narrator-portrait")).not.toBeNull();
    const choiceA = screen.getByRole("button", { name: /Ⓐ/i });
    const choiceB = screen.getByRole("button", { name: /Ⓑ/i });
    expect(choiceA).toBeTruthy();
    expect(choiceB).toBeTruthy();

    // Clicking choice A opens RSVP modal (or active proximity zone)
    const dialog = container.querySelector("dialog.rpg-detail-dialog") as HTMLDialogElement;
    fireEvent.click(choiceA);
    expect(dialog.open).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
    expect(dialog.open).toBe(false);

    // Clicking choice B opens Acara / Denah modal when events exist
    fireEvent.click(choiceB);
    expect(dialog.open).toBe(true);
    expect(within(dialog).getAllByText(/Buka Google Maps/i).length).toBeGreaterThan(0);
  });

  it("moves couple via Virtual D-Pad and keyboard arrows, triggers proximity zone with Action A, and ignores keys while typing in RSVP inputs", () => {
    const { container } = render(
      <InvitationPlayer bundle={DEMO_BUNDLE} guestName="Budi" />
    );
    fireEvent.click(screen.getByRole("button", { name: /Buka undangan/i }));

    const dpad = screen.getByRole("group", { name: /Kontrol Arah Karakter/i });
    expect(dpad).toBeTruthy();

    const upBtn = screen.getByRole("button", { name: "Jalan Atas" });
    const leftBtn = screen.getByRole("button", { name: "Jalan Kiri" });
    const rightBtn = screen.getByRole("button", { name: "Jalan Kanan" });
    const downBtn = screen.getByRole("button", { name: "Jalan Bawah" });
    expect(upBtn && leftBtn && rightBtn && downBtn).toBeTruthy();

    // Walk from start (120, 304) toward wishes zone (78, 222) using D-Pad clicks
    for (let i = 0; i < 6; i++) fireEvent.click(upBtn);
    for (let i = 0; i < 3; i++) fireEvent.click(leftBtn);

    // Proximity zone updates to TAMAN DOA & RSVP
    expect(screen.getAllByText(/TAMAN DOA & RSVP/i).length).toBeGreaterThan(0);

    // Pressing Action A button opens the detected proximity zone (chapter 5 RSVP modal)
    const dialog = container.querySelector("dialog.rpg-detail-dialog") as HTMLDialogElement;
    const actionABtn = screen.getByRole("button", { name: /Tombol Aksi A/i });
    fireEvent.click(actionABtn);
    expect(dialog.open).toBe(true);
    expect(within(dialog).getByPlaceholderText(/Tulis ucapan/i)).toBeTruthy();

    // Typing WASD/Arrows inside RSVP textarea must NOT move character or close modal
    const textarea = within(dialog).getByPlaceholderText(/Tulis ucapan/i);
    textarea.focus();
    fireEvent.keyDown(textarea, { key: "w" });
    fireEvent.keyDown(textarea, { key: "a" });
    expect(dialog.open).toBe(true);

    // Close modal, then click a map pin -> resets manual free-roam back to pin destination
    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
    expect(dialog.open).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Amplop & Kado/i }));
    expect(dialog.open).toBe(true);
    expect(within(dialog).getAllByText(/Salin Rekening/i).length).toBeGreaterThan(0);
  });
});
