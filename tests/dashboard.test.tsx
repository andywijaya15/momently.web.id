// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { DEMO_BUNDLE } from "../src/db/seed";
import type { InvitationBundle, UserRecord } from "../src/types";

vi.mock("../src/components/rpg/InvitationPlayer", () => ({
  InvitationPlayer: ({
    bundle,
    guestName,
  }: {
    bundle: InvitationBundle;
    guestName?: string;
    compact?: boolean;
  }) => (
    <div data-testid="mock-player">
      <span data-testid="player-venue">{bundle.invitation.venue_bg}</span>
      <span data-testid="player-groom">{bundle.invitation.groom_nickname}</span>
      <span data-testid="player-guest">{guestName}</span>
    </div>
  ),
}));

import { DashboardPage } from "../src/pages/DashboardPage";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeUser(overrides: Partial<UserRecord> = {}): UserRecord {
  return {
    id: "usr-1",
    email: "nadia@contoh.id",
    name: "Nadia",
    role: "user",
    created_at: "2026-11-27T00:00:00.000Z",
    ...overrides,
  };
}

function makeServerBundle(
  overrides: Partial<InvitationBundle["invitation"]> = {}
): InvitationBundle {
  return {
    ...DEMO_BUNDLE,
    invitation: {
      ...DEMO_BUNDLE.invitation,
      id: "inv-user-1",
      user_id: "usr-1",
      slug: "budi-ani",
      status: "draft",
      published_at: null,
      ...overrides,
    },
  };
}

function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("max-width: 980px") ? width <= 980 : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe("DashboardPage", () => {
  beforeEach(() => {
    setViewportWidth(1440);
    window.scrollTo = vi.fn();
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    }) as typeof window.requestAnimationFrame;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("handles Tab Tamu actions: ⋯ disclosure, delete second guest, keep first guest, and hides Kirim WhatsApp/Lihat undangan in Mode coba", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ user: null }))
    );

    render(<DashboardPage onNavigate={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Tema" })).toBeTruthy();
    });

    // Mode coba must NOT expose Lihat undangan
    expect(screen.queryByRole("link", { name: "Lihat undangan" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Tamu" }));

    // Mode coba must NOT expose active Kirim WhatsApp links
    expect(screen.queryByRole("link", { name: "Kirim WhatsApp" })).toBeNull();

    // Add guest with '&' in name
    const guestInput = screen.getByLabelText("Tautan untuk tamu");
    fireEvent.change(guestInput, {
      target: { value: "Bapak Andi & Ibu Ratna beserta keluarga" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tambah" }));

    // Delete second guest via accessible ⋯ menu; one click opens menu without deleting
    const guestList = document.querySelector(".dashboard-guest-list") as HTMLElement;
    const secondOptionBtn = screen.getByRole("button", {
      name: "Opsi untuk Budi Santoso & Partner",
    });
    fireEvent.click(secondOptionBtn);
    expect(secondOptionBtn.getAttribute("aria-expanded")).toBe("true");
    expect(within(guestList).getByText("Budi Santoso & Partner")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Hapus tamu" }));
    expect(within(guestList).queryByText("Budi Santoso & Partner")).toBeNull();
    expect(
      within(guestList).getByText("Bapak Andi & Ibu Ratna beserta keluarga")
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Kirim WhatsApp" })).toBeNull();
  });

  it("encodes '&' properly in WhatsApp URL for a logged-in published account", async () => {
    const user = makeUser();
    const published: InvitationBundle = {
      ...makeServerBundle({
        id: "inv-pub-1",
        slug: "andi-ratna",
        status: "published",
      }),
      guests: [
        {
          id: "gst-1",
          invitation_id: "inv-pub-1",
          name: "Bapak Andi & Ibu Ratna beserta keluarga",
          phone: "",
          group_name: "VIP",
          guest_code: "VIP-1",
          opened_at: null,
          created_at: "2026-11-27T00:00:00.000Z",
        },
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/auth/me") return jsonResponse({ user });
        if (url === "/api/invitations") {
          return jsonResponse({ invitations: [published.invitation] });
        }
        if (url === "/api/invitations/inv-pub-1") return jsonResponse(published);
        return jsonResponse({}, 404);
      })
    );

    render(<DashboardPage onNavigate={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Lihat undangan" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Tamu" }));
    const waLinks = screen.getAllByRole("link", { name: "Kirim WhatsApp" });
    const waUrl = new URL(waLinks[0].getAttribute("href")!);
    const waText = waUrl.searchParams.get("text")!;
    const embeddedUrlMatch = waText.match(/https?:\/\/\S+/);
    expect(embeddedUrlMatch).not.toBeNull();
    const embeddedUrl = new URL(embeddedUrlMatch![0]);
    expect(embeddedUrl.searchParams.get("to")).toBe(
      "Bapak Andi & Ibu Ratna beserta keluarga"
    );
  });

  it("distinguishes step tabs with aria-current='step', option choices with aria-pressed, and preserves inputs across tabs", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ user: null }));
    vi.stubGlobal("fetch", fetchMock);

    render(<DashboardPage onNavigate={vi.fn()} />);

    const temaTab = screen.getByRole("button", { name: "Tema" });
    const acaraTab = screen.getByRole("button", { name: "Acara" });
    expect(temaTab.getAttribute("aria-current")).toBe("step");
    expect(acaraTab.getAttribute("aria-current")).toBeNull();

    // Select a different venue by its image card accessible name and verify aria-pressed & couple header title
    expect(
      screen.getByRole("heading", { level: 1, name: "Nadya & Raka" })
    ).toBeTruthy();
    const beachBtn = screen.getByRole("button", { name: "Tepi Pantai Tropis" });
    expect(beachBtn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(beachBtn);
    expect(beachBtn.getAttribute("aria-pressed")).toBe("true");
    // Decorative PNG has alt=""
    const beachImg = beachBtn.querySelector("img");
    expect(beachImg?.getAttribute("alt")).toBe("");
    // Broken venue PNG still keeps button usable
    fireEvent.error(beachImg!);
    expect(screen.getByRole("button", { name: "Tepi Pantai Tropis" })).toBeTruthy();

    // Switch to Acara, edit groom nickname, switch to Kisah & kado, then back to Acara
    fireEvent.click(acaraTab);
    expect(acaraTab.getAttribute("aria-current")).toBe("step");
    expect(temaTab.getAttribute("aria-current")).toBeNull();

    const nicknameInput = screen.getByLabelText("Nama panggilan mempelai pria");
    fireEvent.change(nicknameInput, { target: { value: "Bagas" } });

    fireEvent.click(screen.getByRole("button", { name: "Kisah & kado" }));
    fireEvent.click(screen.getByRole("button", { name: "Acara" }));
    expect(
      (
        screen.getByLabelText(
          "Nama panggilan mempelai pria"
        ) as HTMLInputElement
      ).value
    ).toBe("Bagas");

    // Unauthenticated mode should not send POST/PUT on clicking header Masuk / Daftar
    fireEvent.click(
      screen.getAllByRole("button", { name: "Masuk / Daftar" })[0]
    );
    expect(fetchMock).toHaveBeenCalledTimes(1); // only /api/auth/me
  });

  it("preserves local edits on login to empty account, saves draft then publishes with the same ID, and keeps saved slug until update succeeds", async () => {
    const user = makeUser();
    const draftSaved = makeServerBundle({
      id: "inv-new-123",
      slug: "bagas-sinta",
      status: "draft",
      groom_nickname: "Bagas",
    });
    const publishedSaved = makeServerBundle({
      id: "inv-new-123",
      slug: "bagas-sinta",
      status: "published",
      groom_nickname: "Bagas",
      published_at: "2026-11-27T01:00:00.000Z",
    });
    const updatedSaved = makeServerBundle({
      id: "inv-new-123",
      slug: "bagas-sinta-baru",
      status: "published",
      groom_nickname: "Bagas",
      published_at: "2026-11-27T01:00:00.000Z",
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || "GET";
      if (url === "/api/auth/me") return jsonResponse({ user: null });
      if (url === "/api/auth/register" && method === "POST") {
        return jsonResponse({ user }, 201);
      }
      if (url === "/api/invitations" && method === "GET") {
        return jsonResponse({ invitations: [] });
      }
      if (url === "/api/invitations" && method === "POST") {
        return jsonResponse(draftSaved, 201);
      }
      if (url === "/api/invitations/inv-new-123" && method === "PUT") {
        const parsed = JSON.parse(String(init?.body || "{}"));
        if (parsed.slug === "bagas-sinta-baru") {
          return jsonResponse(updatedSaved, 200);
        }
        return jsonResponse(publishedSaved, 200);
      }
      if (url === "/api/auth/logout" && method === "POST") {
        return jsonResponse({ ok: true });
      }
      return jsonResponse({ error: "Not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<DashboardPage onNavigate={vi.fn()} />);

    // Local edit before login
    fireEvent.click(screen.getByRole("button", { name: "Acara" }));
    fireEvent.change(screen.getByLabelText("Nama panggilan mempelai pria"), {
      target: { value: "Bagas" },
    });

    // Register into empty account
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "nadia@contoh.id" },
    });
    fireEvent.change(screen.getByLabelText("Kata sandi"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Daftar" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Terbitkan undangan" })
      ).toBeTruthy();
    });

    // Local groom nickname edit preserved, slug is empty placeholder for new account
    expect(
      (
        screen.getByLabelText(
          "Nama panggilan mempelai pria"
        ) as HTMLInputElement
      ).value
    ).toBe("Bagas");
    fireEvent.click(screen.getByRole("button", { name: "Tema" }));
    const slugInput = screen.getByLabelText(
      "Alamat undangan"
    ) as HTMLInputElement;
    expect(slugInput.value).toBe("");

    // Tab Tamu shows draft hint before publishing
    fireEvent.click(screen.getByRole("button", { name: "Tamu" }));
    expect(
      screen.getByText("Terbitkan undangan untuk membagikan tautan")
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Kirim WhatsApp" })).toBeNull();

    // Fill slug and save draft -> POST /api/invitations with status=draft
    fireEvent.click(screen.getByRole("button", { name: "Tema" }));
    fireEvent.change(screen.getByLabelText("Alamat undangan"), {
      target: { value: "bagas-sinta" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan draf" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("Draf tersimpan");
    });
    const postCall = fetchMock.mock.calls.find(
      ([u, o]) => u === "/api/invitations" && o?.method === "POST"
    );
    expect(postCall).toBeTruthy();
    const postPayload = JSON.parse(String(postCall![1]?.body));
    expect(postPayload.status).toBe("draft");
    expect(postPayload.groom_nickname).toBe("Bagas");
    expect(postPayload.events.length).toBeGreaterThan(0);

    // Edit again and publish directly -> PUT /api/invitations/inv-new-123 with status=published
    fireEvent.click(screen.getByRole("button", { name: "Terbitkan undangan" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain(
        "Undangan terbit"
      );
    });
    const putPublishCall = fetchMock.mock.calls.find(
      ([u, o]) => u === "/api/invitations/inv-new-123" && o?.method === "PUT"
    );
    expect(putPublishCall).toBeTruthy();
    expect(JSON.parse(String(putPublishCall![1]?.body)).status).toBe(
      "published"
    );

    // Now published: Lihat undangan & Kirim WhatsApp use saved slug "bagas-sinta"
    const viewLink = screen.getByRole("link", {
      name: "Lihat undangan",
    }) as HTMLAnchorElement;
    expect(viewLink.getAttribute("href")).toContain("/u/bagas-sinta");

    // Edit slug without saving yet -> public link & guest WA link MUST keep old saved slug!
    fireEvent.change(screen.getByLabelText("Alamat undangan"), {
      target: { value: "bagas-sinta-baru" },
    });
    expect(viewLink.getAttribute("href")).toContain("/u/bagas-sinta");
    expect(viewLink.getAttribute("href")).not.toContain("bagas-sinta-baru");

    fireEvent.click(screen.getByRole("button", { name: "Tamu" }));
    const waHrefBeforeUpdate = screen
      .getAllByRole("link", { name: "Kirim WhatsApp" })[0]
      .getAttribute("href")!;
    expect(decodeURIComponent(waHrefBeforeUpdate)).toContain("/u/bagas-sinta");
    expect(decodeURIComponent(waHrefBeforeUpdate)).not.toContain(
      "bagas-sinta-baru"
    );

    // Click Perbarui undangan -> updates slug everywhere
    fireEvent.click(screen.getByRole("button", { name: "Perbarui undangan" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain(
        "Undangan diperbarui"
      );
    });
    expect(
      screen.getByRole("link", { name: "Lihat undangan" }).getAttribute("href")
    ).toContain("/u/bagas-sinta-baru");

    // Logout clears saved invitation & links
    fireEvent.click(screen.getByRole("button", { name: "Keluar" }));
    await waitFor(() => {
      expect(screen.queryByRole("link", { name: "Lihat undangan" })).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Perbarui undangan" })
      ).toBeNull();
    });
  });

  it("prevents double clicks during save, handles 409 by focusing slug & preserving edits, and blocks save when account load fails", async () => {
    const user = makeUser();
    const existing = makeServerBundle({
      id: "inv-99",
      slug: "budi-ani",
      status: "published",
    });

    let resolvePendingPut: ((res: Response) => void) | null = null;
    let putCount = 0;

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || "GET";
      if (url === "/api/auth/me") return Promise.resolve(jsonResponse({ user }));
      if (url === "/api/invitations" && method === "GET") {
        return Promise.resolve(
          jsonResponse({ invitations: [existing.invitation] })
        );
      }
      if (url === "/api/invitations/inv-99" && method === "GET") {
        return Promise.resolve(jsonResponse(existing));
      }
      if (url === "/api/invitations/inv-99" && method === "PUT") {
        putCount += 1;
        return new Promise<Response>((resolve) => {
          resolvePendingPut = resolve;
        });
      }
      return Promise.resolve(jsonResponse({ error: "Not found" }, 404));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<DashboardPage onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Perbarui undangan" })
      ).toBeTruthy();
    });

    // Change slug and groom nickname, then double-click Perbarui undangan
    fireEvent.change(screen.getByLabelText("Alamat undangan"), {
      target: { value: "raka-nadya" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Acara" }));
    fireEvent.change(screen.getByLabelText("Nama panggilan mempelai pria"), {
      target: { value: "Bima" },
    });

    const updateBtn = screen.getByRole("button", { name: "Perbarui undangan" });
    fireEvent.click(updateBtn);
    fireEvent.click(updateBtn);

    expect(putCount).toBe(1);
    expect(
      (screen.getByRole("button", { name: "Memperbarui..." }) as HTMLButtonElement)
        .disabled
    ).toBe(true);

    // Resolve with 409 conflict
    await act(async () => {
      resolvePendingPut!(
        jsonResponse({ error: "Slug sudah dipakai." }, 409)
      );
    });

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Alamat undangan sudah dipakai"
      );
    });
    // Switched back to Tema and focused slug input while preserving edits
    const slugField = screen.getByLabelText("Alamat undangan") as HTMLInputElement;
    expect(document.activeElement).toBe(slugField);
    expect(slugField.value).toBe("raka-nadya");

    fireEvent.click(screen.getByRole("button", { name: "Acara" }));
    expect(
      (
        screen.getByLabelText(
          "Nama panggilan mempelai pria"
        ) as HTMLInputElement
      ).value
    ).toBe("Bima");
  });

  it("disables save/publish when account invitation loading fails", async () => {
    const user = makeUser();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/auth/me") return jsonResponse({ user });
        if (url === "/api/invitations") return jsonResponse({ error: "Server error" }, 500);
        return jsonResponse({}, 404);
      })
    );

    render(<DashboardPage onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Gagal memuat undangan akun"
      );
    });

    expect(
      (
        screen.getByRole("button", {
          name: "Terbitkan undangan",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Simpan draf" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("provides mobile Edit | Pratinjau switcher preserving tab, edits, scroll, and restores two columns on desktop resize", async () => {
    setViewportWidth(390);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ user: null }))
    );

    render(<DashboardPage onNavigate={vi.fn()} />);

    const editToggle = screen.getByRole("button", { name: "Edit" });
    const previewToggle = screen.getByRole("button", { name: "Pratinjau" });
    expect(editToggle.getAttribute("aria-pressed")).toBe("true");
    expect(previewToggle.getAttribute("aria-pressed")).toBe("false");

    const editorPane = screen
      .getByRole("navigation", { name: "Bagian editor undangan" })
      .closest(".dashboard-editor-pane") as HTMLElement;
    const previewPane = screen
      .getByTestId("mock-player")
      .closest(".dashboard-preview-pane") as HTMLElement;

    expect(editorPane.hidden).toBe(false);
    expect(previewPane.hidden).toBe(true);

    // Change venue in Tema, switch to Pratinjau, verify live change
    fireEvent.click(screen.getByRole("button", { name: /Tepi Pantai Tropis/ }));
    Object.defineProperty(window, "scrollY", { configurable: true, value: 420 });
    fireEvent.click(previewToggle);

    expect(editorPane.hidden).toBe(true);
    expect(previewPane.hidden).toBe(false);
    expect(screen.getByTestId("player-venue").textContent).toBe(
      "venue_beach_ceremony"
    );

    // Switch back to Edit: restores scrollY and keeps Tema active
    fireEvent.click(editToggle);
    expect(editorPane.hidden).toBe(false);
    expect(previewPane.hidden).toBe(true);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 420);
    expect(
      screen.getByRole("button", { name: "Tema" }).getAttribute("aria-current")
    ).toBe("step");

    // Switch to Pratinjau again, then resize viewport to 1440px -> both columns visible & single player
    fireEvent.click(previewToggle);
    act(() => {
      setViewportWidth(1440);
      window.dispatchEvent(new Event("resize"));
    });

    await waitFor(() => {
      expect(editorPane.hidden).toBe(false);
      expect(previewPane.hidden).toBe(false);
      expect(screen.getAllByTestId("mock-player")).toHaveLength(1);
    });
  });

  it("ignores stale pending save/load responses after user logs out", async () => {
    const userA = makeUser({ id: "usr-a", email: "a@contoh.id", name: "Akun A" });
    const bundleA: InvitationBundle = {
      ...makeServerBundle({
        id: "inv-a",
        user_id: "usr-a",
        slug: "akun-a",
        status: "published",
        groom_nickname: "RomeoA",
      }),
      guests: [
        {
          id: "gst-secret-a",
          invitation_id: "inv-a",
          name: "Tamu Rahasia A",
          phone: "",
          group_name: "VIP",
          guest_code: "A-1",
          opened_at: null,
          created_at: "2026-11-27T00:00:00.000Z",
        },
      ],
    };

    let resolvePendingPut: ((res: Response) => void) | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method || "GET";
        if (url === "/api/auth/me") return Promise.resolve(jsonResponse({ user: userA }));
        if (url === "/api/invitations" && method === "GET") {
          return Promise.resolve(jsonResponse({ invitations: [bundleA.invitation] }));
        }
        if (url === "/api/invitations/inv-a" && method === "GET") {
          return Promise.resolve(jsonResponse(bundleA));
        }
        if (url === "/api/invitations/inv-a" && method === "PUT") {
          return new Promise<Response>((resolve) => {
            resolvePendingPut = resolve;
          });
        }
        if (url === "/api/auth/logout" && method === "POST") {
          return Promise.resolve(jsonResponse({ ok: true }));
        }
        return Promise.resolve(jsonResponse({}, 404));
      })
    );

    render(<DashboardPage onNavigate={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Perbarui undangan" })).toBeTruthy();
    });

    // Trigger pending save, then immediately log out before it finishes
    fireEvent.click(screen.getByRole("button", { name: "Perbarui undangan" }));
    expect(resolvePendingPut).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Keluar" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Keluar" })).toBeNull();
    });

    // Stale PUT response finally resolves -> must NOT repopulate Akun A or status
    await act(async () => {
      resolvePendingPut!(jsonResponse(bundleA));
    });

    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("link", { name: "Lihat undangan" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tamu" }));
    expect(screen.queryByText("Tamu Rahasia A")).toBeNull();
  });

  it("preserves local edits after 401 only when same user re-logs in, and never leaks private data to a different empty account", async () => {
    const userA = makeUser({ id: "usr-a", email: "a@contoh.id", name: "Akun A" });
    const userB = makeUser({ id: "usr-b", email: "b@contoh.id", name: "Akun B" });
    const bundleA: InvitationBundle = {
      ...makeServerBundle({
        id: "inv-a",
        user_id: "usr-a",
        slug: "akun-a",
        status: "published",
        groom_nickname: "RakaLama",
      }),
      guests: [
        {
          id: "gst-a",
          invitation_id: "inv-a",
          name: "Tamu Privat A",
          phone: "",
          group_name: "VIP",
          guest_code: "A-1",
          opened_at: null,
          created_at: "2026-11-27T00:00:00.000Z",
        },
      ],
    };

    let activeUser: UserRecord = userA;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method || "GET";
        if (url === "/api/auth/me") return jsonResponse({ user: userA });
        if (url === "/api/auth/login" && method === "POST") {
          const body = JSON.parse(String(init?.body || "{}"));
          activeUser = body.email === "b@contoh.id" ? userB : userA;
          return jsonResponse({ user: activeUser });
        }
        if (url === "/api/invitations" && method === "GET") {
          return jsonResponse({
            invitations: activeUser.id === "usr-a" ? [bundleA.invitation] : [],
          });
        }
        if (url === "/api/invitations/inv-a" && method === "GET") {
          return jsonResponse(bundleA);
        }
        if (url === "/api/invitations/inv-a" && method === "PUT") {
          return jsonResponse({ error: "Unauthorized" }, 401);
        }
        return jsonResponse({}, 404);
      })
    );

    const { unmount } = render(<DashboardPage onNavigate={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Perbarui undangan" })).toBeTruthy();
    });

    // Edit groom nickname then get 401 on save
    fireEvent.click(screen.getByRole("button", { name: "Acara" }));
    fireEvent.change(screen.getByLabelText("Nama panggilan mempelai pria"), {
      target: { value: "RakaRevisi401" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Perbarui undangan" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("Sesi berakhir");
    });

    // Re-login as SAME user A -> local edit RakaRevisi401 must be preserved!
    fireEvent.click(screen.getByRole("button", { name: "Sudah punya akun?" }));
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "a@contoh.id" },
    });
    fireEvent.change(screen.getByLabelText("Kata sandi"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Masuk" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Perbarui undangan" })).toBeTruthy();
    });
    expect(
      (screen.getByLabelText("Nama panggilan mempelai pria") as HTMLInputElement).value
    ).toBe("RakaRevisi401");

    unmount();

    // Now test 401 followed by DIFFERENT empty account B -> private data from A must NOT leak
    activeUser = userA;
    render(<DashboardPage onNavigate={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Perbarui undangan" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Perbarui undangan" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("Sesi berakhir");
    });

    fireEvent.click(screen.getByRole("button", { name: "Sudah punya akun?" }));
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "b@contoh.id" },
    });
    fireEvent.change(screen.getByLabelText("Kata sandi"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Masuk" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Terbitkan undangan" })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: "Tamu" }));
    expect(screen.queryByText("Tamu Privat A")).toBeNull();
  });

  it("loads a clean starter when registering from Mode coba after only picking Tema presets without leaking demo content", async () => {
    const user = makeUser();
    let postPayload: Record<string, unknown> | null = null;
    const savedBlank = {
      ...makeServerBundle({
        id: "inv-clean-1",
        slug: "lidia-andy",
        status: "draft",
        venue_bg: "venue_beach_ceremony",
        groom_name: "",
        groom_nickname: "",
        bride_name: "",
        bride_nickname: "",
        opening_quote: "",
      }),
      events: [
        {
          id: "evt-1",
          invitation_id: "inv-clean-1",
          title: "Akad / Pemberkatan",
          event_date: "2026-12-20",
          start_time: "09:00 WIB",
          end_time: "",
          venue_name: "",
          address: "",
          map_url: "",
          sort_order: 0,
        },
      ],
      love_stories: [],
      gift_accounts: [],
      guests: [],
      rsvps: [],
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method || "GET";
        if (url === "/api/auth/me") return jsonResponse({ user: null });
        if (url === "/api/auth/register" && method === "POST") {
          return jsonResponse({ user }, 201);
        }
        if (url === "/api/invitations" && method === "GET") {
          return jsonResponse({ invitations: [] });
        }
        if (url === "/api/invitations" && method === "POST") {
          postPayload = JSON.parse(String(init?.body || "{}"));
          return jsonResponse(savedBlank, 201);
        }
        return jsonResponse({}, 404);
      })
    );

    render(<DashboardPage onNavigate={vi.fn()} />);

    // Pick Tema preset only without editing couple/event content
    const beachBtn = screen.getByRole("button", { name: "Tepi Pantai Tropis" });
    fireEvent.click(beachBtn);
    expect(beachBtn.getAttribute("aria-pressed")).toBe("true");

    // Register into empty account
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "baru@contoh.id" },
    });
    fireEvent.change(screen.getByLabelText("Kata sandi"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Daftar" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Terbitkan undangan" })
      ).toBeTruthy();
    });

    // Tema choice preserved while slug and demo couple/events/stories/gifts are clean
    expect(
      screen.getByRole("button", { name: "Tepi Pantai Tropis" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect((screen.getByLabelText("Alamat undangan") as HTMLInputElement).value).toBe("");

    fireEvent.click(screen.getByRole("button", { name: "Acara" }));
    expect(
      (screen.getByLabelText("Nama lengkap mempelai wanita") as HTMLInputElement).value
    ).toBe("");
    expect(
      (screen.getByLabelText("Nama panggilan mempelai wanita") as HTMLInputElement).value
    ).toBe("");
    expect(
      (screen.getByLabelText("Nama lengkap mempelai pria") as HTMLInputElement).value
    ).toBe("");
    expect(
      (screen.getByLabelText("Nama panggilan mempelai pria") as HTMLInputElement).value
    ).toBe("");
    expect(screen.getByLabelText("Nama acara 1")).toBeTruthy();
    expect(screen.queryByLabelText("Nama acara 2")).toBeNull();
    expect(document.body.textContent).not.toContain("Raka Pratama");

    fireEvent.click(screen.getByRole("button", { name: "Kisah & kado" }));
    expect(screen.queryByLabelText("Periode kisah 1")).toBeNull();
    expect(screen.queryByLabelText("Nama bank 1")).toBeNull();
    expect((screen.getByLabelText(/Kutipan/) as HTMLTextAreaElement).value).toBe("");
    expect(document.body.textContent).not.toContain("8291049211");

    // Save draft with minimal slug and inspect clean POST payload
    fireEvent.click(screen.getByRole("button", { name: "Tema" }));
    fireEvent.change(screen.getByLabelText("Alamat undangan"), {
      target: { value: "lidia-andy" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan draf" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("Draf tersimpan");
    });

    expect(postPayload).not.toBeNull();
    expect(postPayload!.venue_bg).toBe("venue_beach_ceremony");
    expect(postPayload!.bride_name).toBe("");
    expect(postPayload!.groom_name).toBe("");
    expect(postPayload!.love_stories).toEqual([]);
    expect(postPayload!.gift_accounts).toEqual([]);
    const events = postPayload!.events as Array<Record<string, unknown>>;
    expect(events).toHaveLength(1);
    expect(events[0].end_time).toBe("");
  });

  it("autofills nicknames, slug, and event dates from blank starter while respecting manual edits", async () => {
    const user = makeUser();
    let postPayload: Record<string, unknown> | null = null;
    const saved = makeServerBundle({
      id: "inv-auto-1",
      slug: "lidia-andy-2026",
      status: "draft",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method || "GET";
        if (url === "/api/auth/me") return jsonResponse({ user: null });
        if (url === "/api/auth/register" && method === "POST") {
          return jsonResponse({ user }, 201);
        }
        if (url === "/api/invitations" && method === "GET") {
          return jsonResponse({ invitations: [] });
        }
        if (url === "/api/invitations" && method === "POST") {
          postPayload = JSON.parse(String(init?.body || "{}"));
          return jsonResponse(saved, 201);
        }
        return jsonResponse({}, 404);
      })
    );

    render(<DashboardPage onNavigate={vi.fn()} />);

    // Reset Mode coba explicitly using "Mulai dari kosong"
    fireEvent.click(screen.getByRole("button", { name: "Acara" }));
    fireEvent.click(screen.getByRole("button", { name: "Mulai dari kosong" }));

    expect(
      (screen.getByLabelText("Nama lengkap mempelai wanita") as HTMLInputElement).value
    ).toBe("");

    // Fill bride & groom full names -> nicknames + bride-first slug autofill
    fireEvent.change(screen.getByLabelText("Nama lengkap mempelai wanita"), {
      target: { value: "Lidia Tri Wulansari" },
    });
    fireEvent.change(screen.getByLabelText("Nama lengkap mempelai pria"), {
      target: { value: "Andy Wijaya, S.T." },
    });

    expect(
      (screen.getByLabelText("Nama panggilan mempelai wanita") as HTMLInputElement).value
    ).toBe("Lidia");
    expect(
      (screen.getByLabelText("Nama panggilan mempelai pria") as HTMLInputElement).value
    ).toBe("Andy");

    fireEvent.click(screen.getByRole("button", { name: "Tema" }));
    expect((screen.getByLabelText("Alamat undangan") as HTMLInputElement).value).toBe(
      "lidia-andy"
    );

    // Manually customize slug -> further name changes must NOT overwrite slug
    fireEvent.change(screen.getByLabelText("Alamat undangan"), {
      target: { value: "lidia-andy-2026" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Acara" }));
    fireEvent.change(screen.getByLabelText("Nama lengkap mempelai wanita"), {
      target: { value: "Maya Wulansari" },
    });
    expect(
      (screen.getByLabelText("Nama panggilan mempelai wanita") as HTMLInputElement).value
    ).toBe("Maya");

    fireEvent.click(screen.getByRole("button", { name: "Tema" }));
    expect((screen.getByLabelText("Alamat undangan") as HTMLInputElement).value).toBe(
      "lidia-andy-2026"
    );

    // Manually edit groom nickname -> full name edit must NOT overwrite manual nickname
    fireEvent.click(screen.getByRole("button", { name: "Acara" }));
    fireEvent.change(screen.getByLabelText("Nama panggilan mempelai pria"), {
      target: { value: "Andi" },
    });
    fireEvent.change(screen.getByLabelText("Nama lengkap mempelai pria"), {
      target: { value: "Budi Santoso" },
    });
    expect(
      (screen.getByLabelText("Nama panggilan mempelai pria") as HTMLInputElement).value
    ).toBe("Andi");

    // Change wedding date -> syncs to event_date in POST payload
    fireEvent.change(screen.getByLabelText("Tanggal pernikahan"), {
      target: { value: "2027-01-15" },
    });

    // Register & save draft
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "lidia@contoh.id" },
    });
    fireEvent.change(screen.getByLabelText("Kata sandi"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Daftar" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Simpan draf" })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan draf" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("Draf tersimpan");
    });

    expect(postPayload).not.toBeNull();
    expect(postPayload!.slug).toBe("lidia-andy-2026");
    expect(postPayload!.wedding_date).toBe("2027-01-15");
    const events = postPayload!.events as Array<Record<string, unknown>>;
    expect(events[0].event_date).toBe("2027-01-15");
  });

  it("collapses optional couple details and supports adding/removing events, love stories, and gift accounts down to zero", async () => {
    const user = makeUser();
    let postPayload: Record<string, unknown> | null = null;
    const saved = makeServerBundle({
      id: "inv-opt-1",
      slug: "lidia-andy",
      status: "draft",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method || "GET";
        if (url === "/api/auth/me") return jsonResponse({ user });
        if (url === "/api/invitations" && method === "GET") {
          return jsonResponse({ invitations: [] });
        }
        if (url === "/api/invitations" && method === "POST") {
          postPayload = JSON.parse(String(init?.body || "{}"));
          return jsonResponse(saved, 201);
        }
        return jsonResponse({}, 404);
      })
    );

    render(<DashboardPage onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Terbitkan undangan" })
      ).toBeTruthy();
    });

    // Tab Acara: bride appears before groom, optional parent/dress-code hidden initially
    fireEvent.click(screen.getByRole("button", { name: "Acara" }));
    const brideInput = screen.getByLabelText("Nama lengkap mempelai wanita");
    const groomInput = screen.getByLabelText("Nama lengkap mempelai pria");
    expect(
      Boolean(
        brideInput.compareDocumentPosition(groomInput) &
          Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);

    expect(screen.queryByPlaceholderText("Nama orang tua mempelai wanita")).toBeNull();
    expect(screen.queryByLabelText("Anjuran busana tamu")).toBeNull();

    const toggleBtn = screen.getByRole("button", {
      name: /Tambah orang tua & detail/i,
    });
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByPlaceholderText("Nama orang tua mempelai wanita")).toBeTruthy();
    expect(screen.getByPlaceholderText("Nama orang tua mempelai pria")).toBeTruthy();
    expect(screen.getByLabelText("Anjuran busana tamu")).toBeTruthy();

    // Add 2nd event then remove it back to 1
    expect(screen.queryByLabelText("Nama acara 2")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /\+ Tambah acara/i }));
    expect(screen.getByLabelText("Nama acara 2")).toBeTruthy();
    const removeEventBtns = screen.getAllByRole("button", { name: "Hapus acara" });
    fireEvent.click(removeEventBtns[1]);
    expect(screen.queryByLabelText("Nama acara 2")).toBeNull();

    // Tab Kisah & kado: add & delete stories and gift accounts down to 0, while preserving draft shipping address
    fireEvent.click(screen.getByRole("button", { name: "Kisah & kado" }));
    fireEvent.change(screen.getByLabelText(/Alamat kirim kado fisik/i), {
      target: { value: "Jl. Melati No. 7, Bandung" },
    });

    fireEvent.click(screen.getByRole("button", { name: /\+ Tambah kisah/i }));
    expect(screen.getByLabelText("Periode kisah 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hapus kisah" }));
    expect(screen.queryByLabelText("Periode kisah 1")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /\+ Tambah rekening/i }));
    expect(screen.getByLabelText("Nama bank 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hapus rekening" }));
    expect(screen.queryByLabelText("Nama bank 1")).toBeNull();
    expect(
      (screen.getByLabelText(/Alamat kirim kado fisik/i) as HTMLInputElement).value
    ).toBe("Jl. Melati No. 7, Bandung");

    // Fill slug and save draft -> love_stories: [], gift_accounts: []
    fireEvent.click(screen.getByRole("button", { name: "Tema" }));
    fireEvent.change(screen.getByLabelText("Alamat undangan"), {
      target: { value: "lidia-andy" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan draf" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("Draf tersimpan");
    });

    expect(postPayload).not.toBeNull();
    expect(postPayload!.love_stories).toEqual([]);
    expect(postPayload!.gift_accounts).toEqual([]);
    expect((postPayload!.events as unknown[]).length).toBe(1);
  });

  it("keeps edited and cleared shipping_address when deleting the first gift account in multi-account mode", async () => {
    const user = makeUser();
    const existing = makeServerBundle({
      id: "inv-gift-2",
      slug: "raka-nadya",
      status: "draft",
    });
    let putPayload: Record<string, unknown> | null = null;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method || "GET";
        if (url === "/api/auth/me") return jsonResponse({ user });
        if (url === "/api/invitations" && method === "GET") {
          return jsonResponse({ invitations: [existing.invitation] });
        }
        if (url === "/api/invitations/inv-gift-2" && method === "GET") {
          return jsonResponse(existing);
        }
        if (url === "/api/invitations/inv-gift-2" && method === "PUT") {
          putPayload = JSON.parse(String(init?.body || "{}"));
          return jsonResponse(existing, 200);
        }
        return jsonResponse({}, 404);
      })
    );

    render(<DashboardPage onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Simpan draf" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Kisah & kado" }));
    expect(screen.getByLabelText("Nama bank 1")).toBeTruthy();
    expect(screen.getByLabelText("Nama bank 2")).toBeTruthy();

    const shippingInput = screen.getByLabelText(
      /Alamat kirim kado fisik/i
    ) as HTMLInputElement;

    // 1. Edit shipping address with 2 accounts, then delete Rekening 1 -> must keep edited address
    fireEvent.change(shippingInput, {
      target: { value: "Jl. Sudirman No. 99, Jakarta" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Hapus rekening" })[0]);

    expect(screen.queryByLabelText("Nama bank 2")).toBeNull();
    expect(shippingInput.value).toBe("Jl. Sudirman No. 99, Jakarta");

    // 2. Add a 2nd account, clear shipping address, then delete Rekening 1 -> must stay cleared
    fireEvent.click(screen.getByRole("button", { name: /\+ Tambah rekening/i }));
    expect(screen.getByLabelText("Nama bank 2")).toBeTruthy();

    fireEvent.change(shippingInput, { target: { value: "" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Hapus rekening" })[0]);

    expect(screen.queryByLabelText("Nama bank 2")).toBeNull();
    expect(shippingInput.value).toBe("");

    // Verify saved payload keeps shipping_address as null on remaining account
    fireEvent.click(screen.getByRole("button", { name: "Simpan draf" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("Draf tersimpan");
    });

    expect(putPayload).not.toBeNull();
    const savedGifts = putPayload!.gift_accounts as Array<Record<string, unknown>>;
    expect(savedGifts).toHaveLength(1);
    expect(savedGifts[0].shipping_address).toBeNull();
  });

  it("shows shipping address hint when gift_accounts is empty, preserves draftShippingAddress across save, and includes it once a gift account is added", async () => {
    const user = makeUser();
    const savedEmptyGifts: InvitationBundle = {
      ...makeServerBundle({
        id: "inv-draft-ship",
        slug: "lidia-andy",
        status: "draft",
      }),
      gift_accounts: [],
    };
    const savedWithGift: InvitationBundle = {
      ...savedEmptyGifts,
      gift_accounts: [
        {
          id: "gift-saved-1",
          invitation_id: "inv-draft-ship",
          bank_name: "Bank",
          account_number: "",
          account_holder: "",
          qris_url: null,
          shipping_address: "Jl. Melati No. 7, Bandung",
          sort_order: 0,
        },
      ],
    };
    let putPayload: Record<string, unknown> | null = null;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method || "GET";
        if (url === "/api/auth/me") return jsonResponse({ user });
        if (url === "/api/invitations" && method === "GET") {
          return jsonResponse({ invitations: [] });
        }
        if (url === "/api/invitations" && method === "POST") {
          return jsonResponse(savedEmptyGifts, 201);
        }
        if (url === "/api/invitations/inv-draft-ship" && method === "PUT") {
          putPayload = JSON.parse(String(init?.body || "{}"));
          return jsonResponse(savedWithGift, 200);
        }
        return jsonResponse({}, 404);
      })
    );

    render(<DashboardPage onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Simpan draf" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Kisah & kado" }));
    const hintText =
      "Tambahkan minimal 1 rekening agar alamat kirim kado ikut tersimpan dan tampil di menu Amplop.";
    expect(screen.getByText(hintText)).toBeTruthy();

    const shippingInput = screen.getByLabelText(
      /Alamat kirim kado fisik/i
    ) as HTMLInputElement;
    fireEvent.change(shippingInput, {
      target: { value: "Jl. Melati No. 7, Bandung" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Tema" }));
    fireEvent.change(screen.getByLabelText("Alamat undangan"), {
      target: { value: "lidia-andy" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan draf" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("Draf tersimpan");
    });

    fireEvent.click(screen.getByRole("button", { name: "Kisah & kado" }));
    const shippingAfterSave = screen.getByLabelText(
      /Alamat kirim kado fisik/i
    ) as HTMLInputElement;
    expect(shippingAfterSave.value).toBe("Jl. Melati No. 7, Bandung");
    expect(screen.getByText(hintText)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /\+ Tambah rekening/i }));
    expect(screen.queryByText(hintText)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Simpan draf" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("Draf tersimpan");
    });

    expect(putPayload).not.toBeNull();
    const sentGifts = putPayload!.gift_accounts as Array<Record<string, unknown>>;
    expect(sentGifts).toHaveLength(1);
    expect(sentGifts[0].shipping_address).toBe("Jl. Melati No. 7, Bandung");
  });
});
