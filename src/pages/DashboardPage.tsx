import React, { useCallback, useEffect, useRef, useState } from "react";
import { InvitationPlayer } from "../components/rpg/InvitationPlayer";
import { DEMO_BUNDLE } from "../db/seed";
import {
  ATTIRE_OPTIONS,
  PET_OPTIONS,
  VENUE_OPTIONS,
  getAssetMeta,
} from "../lib/assets";
import type {
  AttireStyle,
  CompanionPetKey,
  InvitationBundle,
  MusicTheme,
  UserRecord,
  VenueBgKey,
} from "../types";

export interface DashboardPageProps {
  onNavigate: (path: string) => void;
}

interface SavedInvitationMeta {
  id: string;
  status: "draft" | "published";
  slug: string;
}

interface StatusBanner {
  tone: "info" | "success" | "error";
  text: string;
}

interface PendingAuthRecovery {
  userId: string;
  invitationId: string;
  bundle: InvitationBundle;
  savedMeta: SavedInvitationMeta | null;
}

const STEP_TABS: ReadonlyArray<{ step: 1 | 2 | 3 | 4; label: string }> = [
  { step: 1, label: "Tema" },
  { step: 2, label: "Acara" },
  { step: 3, label: "Kisah & kado" },
  { step: 4, label: "Tamu" },
];

const MUSIC_OPTIONS: ReadonlyArray<{ key: MusicTheme; label: string }> = [
  { key: "gamelan", label: "Gamelan & Angklung Jawa" },
  { key: "romantis", label: "Biola & Gramofon Romantis" },
];

function checkMobileViewport(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(max-width: 980px)").matches;
  }
  return window.innerWidth <= 980;
}

function createBlankStarterBundle(): InvitationBundle {
  return {
    ...DEMO_BUNDLE,
    invitation: {
      ...DEMO_BUNDLE.invitation,
      id: "",
      user_id: "",
      slug: "",
      status: "draft",
      published_at: null,
      views_count: 0,
    },
    guests: [],
    rsvps: [],
  };
}

export function buildPublicInvitationUrl(
  slug: string,
  guestName?: string,
  hostname = typeof window !== "undefined" ? window.location.hostname : "localhost",
  origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:5173"
): string {
  const cleanHost = hostname.toLowerCase().split(":")[0];
  const isProdDomain =
    cleanHost === "momently.web.id" || cleanHost.endsWith(".momently.web.id");
  const base = isProdDomain
    ? `https://${slug}.momently.web.id`
    : `${origin}/u/${slug}`;
  return guestName ? `${base}?to=${encodeURIComponent(guestName)}` : base;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const [user, setUser] = useState<UserRecord | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [bundle, setBundle] = useState<InvitationBundle>(DEMO_BUNDLE);
  const [savedMeta, setSavedMeta] = useState<SavedInvitationMeta | null>(null);
  const [accountLoadState, setAccountLoadState] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [statusBanner, setStatusBanner] = useState<StatusBanner | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savingTarget, setSavingTarget] = useState<"draft" | "published" | null>(
    null
  );
  const [failedSaveTarget, setFailedSaveTarget] = useState<
    "draft" | "published" | null
  >(null);

  const [newGuestName, setNewGuestName] = useState("");
  const [openGuestMenuId, setOpenGuestMenuId] = useState<string | null>(null);
  const [brokenVenueImgs, setBrokenVenueImgs] = useState<Record<string, boolean>>({});
  const [isMobileLayout, setIsMobileLayout] = useState<boolean>(checkMobileViewport);
  const [mobilePane, setMobilePane] = useState<"edit" | "preview">("edit");

  const sessionEpochRef = useRef(0);
  const bundleSourceRef = useRef<"demo" | "account">("demo");
  const pendingRecoveryRef = useRef<PendingAuthRecovery | null>(null);
  const loadAbortRef = useRef<AbortController | null>(null);
  const saveAbortRef = useRef<AbortController | null>(null);

  const hasEditedSlugRef = useRef(false);
  const editScrollYRef = useRef(0);
  const prevMobilePaneRef = useRef<"edit" | "preview">("edit");
  const pendingFocusRef = useRef<"slug" | "email" | null>(null);
  const slugInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const guestNameInputRef = useRef<HTMLInputElement | null>(null);
  const guestMenuBtnRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const guestMenuWrapRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());

  const cancelInFlightRequests = useCallback(() => {
    sessionEpochRef.current += 1;
    loadAbortRef.current?.abort();
    loadAbortRef.current = null;
    saveAbortRef.current?.abort();
    saveAbortRef.current = null;
    setIsSaving(false);
    setSavingTarget(null);
  }, []);

  const loadUserInvitation = useCallback(async (targetUser: UserRecord) => {
    const myEpoch = sessionEpochRef.current;
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;

    setAccountLoadState("loading");
    try {
      const listRes = await fetch("/api/invitations", {
        signal: controller.signal,
      });
      if (sessionEpochRef.current !== myEpoch || controller.signal.aborted) {
        return;
      }
      if (listRes.status === 401) {
        setUser(null);
        setSavedMeta(null);
        setAccountLoadState("idle");
        return;
      }
      if (!listRes.ok) {
        setAccountLoadState("error");
        setStatusBanner({
          tone: "error",
          text: "Gagal memuat undangan akun. Muat ulang sebelum menyimpan.",
        });
        return;
      }
      const listData = await listRes.json();
      if (sessionEpochRef.current !== myEpoch || controller.signal.aborted) {
        return;
      }
      const first = listData?.invitations?.[0];
      const recovery = pendingRecoveryRef.current;

      if (first?.id) {
        if (
          recovery &&
          recovery.userId === targetUser.id &&
          recovery.invitationId === first.id
        ) {
          pendingRecoveryRef.current = null;
          bundleSourceRef.current = "account";
          setBundle(recovery.bundle);
          setSavedMeta(recovery.savedMeta);
          setAccountLoadState("ready");
          setStatusBanner({
            tone: "info",
            text: "Sesi dipulihkan beserta perubahan terakhir. Silakan simpan ulang.",
          });
          return;
        }

        const detailRes = await fetch(`/api/invitations/${first.id}`, {
          signal: controller.signal,
        });
        if (sessionEpochRef.current !== myEpoch || controller.signal.aborted) {
          return;
        }
        if (!detailRes.ok) {
          setAccountLoadState("error");
          setStatusBanner({
            tone: "error",
            text: "Gagal memuat detail undangan akun. Muat ulang sebelum menyimpan.",
          });
          return;
        }
        const fullBundle = (await detailRes.json()) as InvitationBundle;
        if (sessionEpochRef.current !== myEpoch || controller.signal.aborted) {
          return;
        }
        pendingRecoveryRef.current = null;
        bundleSourceRef.current = "account";
        setBundle(fullBundle);
        setSavedMeta({
          id: fullBundle.invitation.id,
          status: fullBundle.invitation.status,
          slug: fullBundle.invitation.slug,
        });
        hasEditedSlugRef.current = false;
        setAccountLoadState("ready");
      } else {
        if (
          recovery &&
          recovery.userId === targetUser.id &&
          recovery.invitationId === ""
        ) {
          pendingRecoveryRef.current = null;
          bundleSourceRef.current = "account";
          setBundle(recovery.bundle);
          setSavedMeta(null);
          setAccountLoadState("ready");
          setStatusBanner({
            tone: "info",
            text: "Sesi dipulihkan beserta perubahan terakhir. Silakan simpan ulang.",
          });
          return;
        }

        pendingRecoveryRef.current = null;
        setSavedMeta(null);
        if (bundleSourceRef.current === "account") {
          setBundle(createBlankStarterBundle());
          hasEditedSlugRef.current = false;
        } else {
          setBundle((prev) => ({
            ...prev,
            invitation: {
              ...prev.invitation,
              id: "",
              status: "draft",
              slug: hasEditedSlugRef.current ? prev.invitation.slug : "",
            },
          }));
        }
        bundleSourceRef.current = "account";
        setAccountLoadState("ready");
      }
    } catch {
      if (sessionEpochRef.current !== myEpoch || controller.signal.aborted) {
        return;
      }
      setAccountLoadState("error");
      setStatusBanner({
        tone: "error",
        text: "Tidak dapat terhubung ke server untuk memuat data akun.",
      });
    }
  }, []);

  useEffect(() => {
    const startEpoch = sessionEpochRef.current;
    const controller = new AbortController();
    fetch("/api/auth/me", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (sessionEpochRef.current !== startEpoch || controller.signal.aborted) {
          return;
        }
        if (d?.user) {
          setUser(d.user);
          void loadUserInvitation(d.user);
        }
      })
      .catch(() => {});
    return () => {
      controller.abort();
    };
  }, [loadUserInvitation]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncViewport = () => setIsMobileLayout(checkMobileViewport());
    syncViewport();
    window.addEventListener("resize", syncViewport);
    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(max-width: 980px)")
        : null;
    mq?.addEventListener?.("change", syncViewport);
    return () => {
      window.removeEventListener("resize", syncViewport);
      mq?.removeEventListener?.("change", syncViewport);
    };
  }, []);

  useEffect(() => {
    if (
      isMobileLayout &&
      prevMobilePaneRef.current === "preview" &&
      mobilePane === "edit"
    ) {
      const targetY = editScrollYRef.current;
      requestAnimationFrame(() => {
        window.scrollTo?.(0, targetY);
      });
    }
    prevMobilePaneRef.current = mobilePane;
  }, [isMobileLayout, mobilePane]);

  useEffect(() => {
    if (isSaving || !pendingFocusRef.current) return;
    const target = pendingFocusRef.current;
    if (target === "slug" && step === 1 && (!isMobileLayout || mobilePane === "edit")) {
      pendingFocusRef.current = null;
      slugInputRef.current?.focus();
    } else if (target === "email" && !user) {
      pendingFocusRef.current = null;
      emailInputRef.current?.focus();
    }
  }, [isSaving, step, isMobileLayout, mobilePane, user]);

  useEffect(() => {
    if (!openGuestMenuId) return;
    const onPointerDown = (e: PointerEvent) => {
      const wrap = guestMenuWrapRefs.current.get(openGuestMenuId);
      if (wrap && !wrap.contains(e.target as Node)) {
        setOpenGuestMenuId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        const trigger = guestMenuBtnRefs.current.get(openGuestMenuId);
        setOpenGuestMenuId(null);
        trigger?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openGuestMenuId]);

  const focusAuthForm = () => {
    setStatusBanner({
      tone: "info",
      text: "Masuk atau daftar akun terlebih dahulu untuk menyimpan dan menerbitkan undangan.",
    });
    requestAnimationFrame(() => {
      emailInputRef.current?.focus();
    });
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setStatusBanner(null);
    cancelInFlightRequests();
    const myEpoch = sessionEpochRef.current;
    const endpoint =
      authMode === "register" ? "/api/auth/register" : "/api/auth/login";
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, name }),
      });
      if (sessionEpochRef.current !== myEpoch) return;
      const data = await res.json();
      if (sessionEpochRef.current !== myEpoch) return;
      if (!res.ok) {
        setAuthError(data.error || "Gagal masuk.");
        return;
      }
      setUser(data.user);
      await loadUserInvitation(data.user);
    } catch {
      if (sessionEpochRef.current === myEpoch) {
        setAuthError("Gagal menghubungi server.");
      }
    }
  };

  const handleLogout = async () => {
    cancelInFlightRequests();
    pendingRecoveryRef.current = null;
    bundleSourceRef.current = "demo";
    setUser(null);
    setSavedMeta(null);
    setAccountLoadState("idle");
    setBundle(DEMO_BUNDLE);
    hasEditedSlugRef.current = false;
    setStatusBanner(null);
    setFailedSaveTarget(null);
    setNewGuestName("");
    setOpenGuestMenuId(null);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  };

  const updateInv = (patch: Partial<InvitationBundle["invitation"]>) => {
    if ("slug" in patch) {
      hasEditedSlugRef.current = true;
    }
    setBundle((prev) => ({
      ...prev,
      invitation: { ...prev.invitation, ...patch },
    }));
  };

  const handleSave = async (targetStatus: "draft" | "published") => {
    if (!user) {
      focusAuthForm();
      return;
    }
    if (accountLoadState !== "ready" || isSaving) {
      return;
    }

    const inv = bundle.invitation;
    if (!inv.slug.trim()) {
      setStep(1);
      if (isMobileLayout) setMobilePane("edit");
      pendingFocusRef.current = "slug";
      setStatusBanner({
        tone: "error",
        text: "Isi alamat undangan terlebih dahulu (contoh: budi-ani).",
      });
      return;
    }

    const myEpoch = sessionEpochRef.current;
    const myUserId = user.id;
    saveAbortRef.current?.abort();
    const controller = new AbortController();
    saveAbortRef.current = controller;

    setIsSaving(true);
    setSavingTarget(targetStatus);
    setFailedSaveTarget(null);
    setStatusBanner(null);

    try {
      const url = savedMeta ? `/api/invitations/${savedMeta.id}` : "/api/invitations";
      const method = savedMeta ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...inv,
          status: targetStatus,
          events: bundle.events,
          love_stories: bundle.love_stories,
          gallery_photos: bundle.gallery_photos,
          gift_accounts: bundle.gift_accounts,
          guests: bundle.guests,
        }),
      });

      if (sessionEpochRef.current !== myEpoch || controller.signal.aborted) {
        return;
      }

      if (res.ok) {
        const wasPublished = savedMeta?.status === "published";
        const saved = (await res.json()) as InvitationBundle;
        if (sessionEpochRef.current !== myEpoch || controller.signal.aborted) {
          return;
        }
        pendingRecoveryRef.current = null;
        bundleSourceRef.current = "account";
        setBundle(saved);
        setSavedMeta({
          id: saved.invitation.id,
          status: saved.invitation.status,
          slug: saved.invitation.slug,
        });
        hasEditedSlugRef.current = false;

        const message =
          targetStatus === "draft"
            ? "Draf tersimpan"
            : wasPublished
              ? "Undangan diperbarui"
              : "Undangan terbit";
        setStatusBanner({ tone: "success", text: message });
        return;
      }

      const err = await res.json().catch(() => ({}));
      if (sessionEpochRef.current !== myEpoch || controller.signal.aborted) {
        return;
      }

      if (res.status === 401) {
        pendingRecoveryRef.current = {
          userId: myUserId,
          invitationId: savedMeta?.id || "",
          bundle,
          savedMeta,
        };
        bundleSourceRef.current = "account";
        setUser(null);
        setSavedMeta(null);
        setAccountLoadState("idle");
        pendingFocusRef.current = "email";
        setStatusBanner({
          tone: "error",
          text: "Sesi berakhir. Masuk kembali untuk menyimpan perubahan.",
        });
        return;
      }

      if (res.status === 409) {
        setStep(1);
        if (isMobileLayout) setMobilePane("edit");
        pendingFocusRef.current = "slug";
        setStatusBanner({
          tone: "error",
          text: "Alamat undangan sudah dipakai. Pilih alamat lain.",
        });
        return;
      }

      setFailedSaveTarget(targetStatus);
      setStatusBanner({
        tone: "error",
        text: err.error || "Gagal menyimpan undangan. Silakan coba lagi.",
      });
    } catch {
      if (sessionEpochRef.current !== myEpoch || controller.signal.aborted) {
        return;
      }
      setFailedSaveTarget(targetStatus);
      setStatusBanner({
        tone: "error",
        text: "Gagal terhubung ke server. Isianmu tetap aman — silakan coba lagi.",
      });
    } finally {
      if (sessionEpochRef.current === myEpoch) {
        setIsSaving(false);
        setSavingTarget(null);
      }
    }
  };

  const handleAddGuest = () => {
    const trimmed = newGuestName.trim();
    if (!trimmed) return;
    setBundle((prev) => ({
      ...prev,
      guests: [
        {
          id: `gst-${Date.now()}-${prev.guests.length}`,
          invitation_id: prev.invitation.id,
          name: trimmed,
          phone: "",
          group_name: "VIP",
          guest_code: `VIP-${prev.guests.length + 1}`,
          opened_at: null,
          created_at: new Date().toISOString(),
        },
        ...prev.guests,
      ],
    }));
    setNewGuestName("");
  };

  const handleDeleteGuest = (guestId: string) => {
    const idx = bundle.guests.findIndex((g) => g.id === guestId);
    const remaining = bundle.guests.filter((g) => g.id !== guestId);
    setBundle((prev) => ({
      ...prev,
      guests: prev.guests.filter((g) => g.id !== guestId),
    }));
    setOpenGuestMenuId(null);

    requestAnimationFrame(() => {
      const nextGuest = remaining[idx] || remaining[idx - 1];
      if (nextGuest) {
        guestMenuBtnRefs.current.get(nextGuest.id)?.focus();
      } else {
        guestNameInputRef.current?.focus();
      }
    });
  };

  const handleDeleteRsvp = async (rsvpId: string) => {
    if (savedMeta?.id) {
      await fetch(`/api/invitations/${savedMeta.id}/rsvps/${rsvpId}`, {
        method: "DELETE",
      }).catch(() => {});
    }
    setBundle((prev) => ({
      ...prev,
      rsvps: prev.rsvps.filter((r) => r.id !== rsvpId),
    }));
  };

  const handleSwitchMobilePane = (nextPane: "edit" | "preview") => {
    if (nextPane === mobilePane) return;
    if (mobilePane === "edit" && nextPane === "preview") {
      editScrollYRef.current = typeof window !== "undefined" ? window.scrollY : 0;
      setMobilePane("preview");
      if (typeof window !== "undefined") {
        window.scrollTo?.(0, 0);
      }
      return;
    }
    setMobilePane("edit");
  };

  const inv = bundle.invitation;
  const groomNick = inv.groom_nickname.trim();
  const brideNick = inv.bride_nickname.trim();
  const coupleTitle =
    brideNick || groomNick
      ? `${brideNick || "Mempelai Wanita"} & ${groomNick || "Mempelai Pria"}`
      : "Undangan saya";

  const isPublished = Boolean(user && savedMeta?.status === "published");
  const isDraftOrNewAccount = Boolean(user && savedMeta?.status !== "published");
  const canSharePublicLinks = isPublished;
  const activeShareSlug = isPublished ? savedMeta!.slug : "";
  const publicInvitationHref = isPublished
    ? buildPublicInvitationUrl(savedMeta!.slug)
    : null;
  const saveBlocked = isSaving || accountLoadState !== "ready";

  const statusBadge = !user
    ? { label: "Mode coba", cls: "" }
    : accountLoadState === "loading"
      ? { label: "Memuat data...", cls: "" }
      : accountLoadState === "error"
        ? { label: "Gagal memuat", cls: "" }
        : savedMeta?.status === "published"
          ? { label: "Terbit", cls: "is-published" }
          : { label: "Draf", cls: "is-draft" };

  const primaryActionLabel = isPublished
    ? isSaving && savingTarget === "published"
      ? "Memperbarui..."
      : "Perbarui undangan"
    : isSaving && savingTarget === "published"
      ? "Menerbitkan..."
      : "Terbitkan undangan";

  const draftActionLabel =
    isSaving && savingTarget === "draft" ? "Menyimpan draf..." : "Simpan draf";

  const hideEditorPane = isMobileLayout && mobilePane !== "edit";
  const hidePreviewPane = isMobileLayout && mobilePane !== "preview";

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <div className="dashboard-header-left">
          <button
            type="button"
            className="dashboard-brand-btn"
            onClick={() => onNavigate("/")}
          >
            <img
              src={getAssetMeta("icon_rings").png}
              alt=""
              className="pixel-icon-sm"
            />
            <span>MOMENTLY STUDIO</span>
          </button>
          <div className="dashboard-title-row">
            <h1 className="dashboard-couple-title">{coupleTitle}</h1>
            <span className={`dashboard-status-pill ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
          </div>
        </div>

        <div className="dashboard-header-right">
          {user ? (
            <>
              <button
                type="button"
                className="dash-btn-primary"
                disabled={saveBlocked}
                onClick={() => void handleSave("published")}
              >
                {primaryActionLabel}
              </button>
              {publicInvitationHref && (
                <a
                  href={publicInvitationHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dash-btn-secondary"
                >
                  Lihat undangan
                </a>
              )}
              <div className="dashboard-account-group" aria-label="Akun pengantin">
                <span className="dashboard-user-chip" title={user.email}>
                  {user.email}
                </span>
                <button
                  type="button"
                  className="dash-btn-secondary"
                  onClick={() => void handleLogout()}
                >
                  Keluar
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              className="dash-btn-secondary"
              onClick={focusAuthForm}
            >
              Masuk / Daftar
            </button>
          )}
        </div>
      </header>

      {statusBanner && (
        <div
          className={`dashboard-banner tone-${statusBanner.tone}`}
          role={statusBanner.tone === "error" ? "alert" : "status"}
          aria-live={statusBanner.tone === "error" ? "assertive" : "polite"}
        >
          <span>{statusBanner.text}</span>
          {accountLoadState === "error" && user && (
            <button
              type="button"
              className="dash-btn-secondary"
              onClick={() => void loadUserInvitation(user)}
            >
              Muat ulang data
            </button>
          )}
          {failedSaveTarget && accountLoadState === "ready" && (
            <button
              type="button"
              className="dash-btn-secondary"
              disabled={isSaving}
              onClick={() => void handleSave(failedSaveTarget)}
            >
              Coba lagi
            </button>
          )}
        </div>
      )}

      {!user && (
        <div className="builder-card dashboard-auth-card">
          <div className="dashboard-auth-layout">
            <div className="dashboard-auth-copy">
              <strong className="dashboard-auth-title">
                Masuk atau daftar untuk menyimpan
              </strong>
              <p className="dashboard-auth-desc">
                Kamu bisa mencoba editor dan pratinjau sekarang. Masuk atau buat akun
                agar undanganmu bisa disimpan sebagai draf dan diterbitkan.
              </p>
            </div>
            <form onSubmit={handleAuth} className="dashboard-auth-form">
              {authMode === "register" && (
                <input
                  type="text"
                  placeholder="Nama panggilan"
                  aria-label="Nama panggilan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="form-input dashboard-auth-input"
                />
              )}
              <input
                ref={emailInputRef}
                type="email"
                placeholder="Email"
                aria-label="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="form-input dashboard-auth-input"
              />
              <input
                type="password"
                placeholder="Kata sandi"
                aria-label="Kata sandi"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="form-input dashboard-auth-input"
              />
              <button type="submit" className="dash-btn-primary">
                {authMode === "register" ? "Daftar" : "Masuk"}
              </button>
              <button
                type="button"
                className="dash-btn-secondary"
                onClick={() =>
                  setAuthMode(authMode === "register" ? "login" : "register")
                }
              >
                {authMode === "register" ? "Sudah punya akun?" : "Buat akun"}
              </button>
            </form>
          </div>
          {authError && (
            <div className="dashboard-auth-error" role="alert">
              {authError}
            </div>
          )}
        </div>
      )}

      {isMobileLayout && (
        <div
          className="dashboard-mobile-switcher"
          role="group"
          aria-label="Tampilan editor dan pratinjau"
        >
          <button
            type="button"
            className="dashboard-mobile-tab"
            aria-pressed={mobilePane === "edit"}
            onClick={() => handleSwitchMobilePane("edit")}
          >
            Edit
          </button>
          <button
            type="button"
            className="dashboard-mobile-tab"
            aria-pressed={mobilePane === "preview"}
            onClick={() => handleSwitchMobilePane("preview")}
          >
            Pratinjau
          </button>
        </div>
      )}

      <div className="dashboard-builder-grid">
        {/* LEFT: 4-STEP COUPLE BUILDER */}
        <div
          className={`builder-card dashboard-editor-pane${
            hideEditorPane ? " dashboard-pane-hidden" : ""
          }`}
          hidden={hideEditorPane}
        >
          <nav className="dashboard-step-tabs" aria-label="Bagian editor undangan">
            {STEP_TABS.map((item) => (
              <button
                key={item.step}
                type="button"
                className="dashboard-step-tab"
                aria-current={step === item.step ? "step" : undefined}
                onClick={() => setStep(item.step)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <fieldset className="dashboard-fieldset" disabled={isSaving}>
            {step === 1 && (
              <div>
                <div className="form-group">
                  <label id="dash-venue-label">Lokasi dan suasana</label>
                  <div
                    className="dash-venue-grid"
                    role="group"
                    aria-labelledby="dash-venue-label"
                  >
                    {VENUE_OPTIONS.map((v) => {
                      const selected = inv.venue_bg === v.key;
                      const broken = Boolean(brokenVenueImgs[v.key]);
                      return (
                        <button
                          key={v.key}
                          type="button"
                          className="dash-venue-card"
                          aria-pressed={selected}
                          onClick={() =>
                            updateInv({ venue_bg: v.key as VenueBgKey })
                          }
                        >
                          <span className="dash-venue-thumb">
                            {broken ? (
                              <span className="dash-venue-fallback" aria-hidden="true">
                                Gambar venue
                              </span>
                            ) : (
                              <img
                                src={getAssetMeta(v.key).png}
                                alt=""
                                onError={() =>
                                  setBrokenVenueImgs((prev) => ({
                                    ...prev,
                                    [v.key]: true,
                                  }))
                                }
                              />
                            )}
                            {selected && (
                              <span className="dash-venue-check" aria-hidden="true">
                                ✓
                              </span>
                            )}
                          </span>
                          <span className="dash-venue-label">{v.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="form-group">
                  <label>Busana pengantin</label>
                  <div className="dash-choice-grid">
                    {ATTIRE_OPTIONS.map((a) => {
                      const selected = inv.attire_style === a.key;
                      return (
                        <button
                          key={a.key}
                          type="button"
                          className="dash-choice-btn"
                          aria-pressed={selected}
                          onClick={() =>
                            updateInv({ attire_style: a.key as AttireStyle })
                          }
                        >
                          <span className="dash-choice-check" aria-hidden="true">
                            {selected ? "✓" : ""}
                          </span>
                          <span>{a.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="form-group">
                  <label>Hewan pendamping</label>
                  <div className="dash-choice-grid">
                    {PET_OPTIONS.map((p) => {
                      const selected = inv.companion_pet === p.key;
                      return (
                        <button
                          key={p.key}
                          type="button"
                          className="dash-choice-btn"
                          aria-pressed={selected}
                          onClick={() =>
                            updateInv({
                              companion_pet: p.key as CompanionPetKey,
                            })
                          }
                        >
                          <span className="dash-choice-check" aria-hidden="true">
                            {selected ? "✓" : ""}
                          </span>
                          <span>{p.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="form-group">
                  <label>Musik undangan</label>
                  <div className="dash-choice-grid">
                    {MUSIC_OPTIONS.map((m) => {
                      const selected = inv.music_theme === m.key;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          className="dash-choice-btn"
                          aria-pressed={selected}
                          onClick={() => updateInv({ music_theme: m.key })}
                        >
                          <span className="dash-choice-check" aria-hidden="true">
                            {selected ? "✓" : ""}
                          </span>
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="dash-slug-input">Alamat undangan</label>
                  <input
                    id="dash-slug-input"
                    ref={slugInputRef}
                    type="text"
                    placeholder="contoh: budi-ani"
                    value={inv.slug}
                    onChange={(e) => updateInv({ slug: e.target.value })}
                    className="form-input"
                  />
                  <p className="dashboard-field-hint">
                    {inv.slug.trim()
                      ? `${inv.slug.trim()}.momently.web.id`
                      : "Gunakan huruf kecil, angka, atau tanda hubung."}
                  </p>
                </div>
              </div>
            )}

            {step === 2 && (
              <div>
                <div className="form-group">
                  <label htmlFor="dash-groom-name">
                    Nama lengkap &amp; panggilan mempelai pria
                  </label>
                  <div className="dashboard-form-row-2-1">
                    <input
                      id="dash-groom-name"
                      type="text"
                      placeholder="Nama lengkap mempelai pria"
                      value={inv.groom_name}
                      onChange={(e) => updateInv({ groom_name: e.target.value })}
                      className="form-input"
                    />
                    <input
                      type="text"
                      aria-label="Nama panggilan mempelai pria"
                      placeholder="Panggilan"
                      value={inv.groom_nickname}
                      onChange={(e) =>
                        updateInv({ groom_nickname: e.target.value })
                      }
                      className="form-input"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="dash-groom-parents">
                    Orang tua &amp; Instagram mempelai pria
                  </label>
                  <div className="dashboard-form-row-2-1">
                    <input
                      id="dash-groom-parents"
                      type="text"
                      placeholder="Nama orang tua mempelai pria"
                      value={inv.groom_parents}
                      onChange={(e) =>
                        updateInv({ groom_parents: e.target.value })
                      }
                      className="form-input"
                    />
                    <input
                      type="text"
                      aria-label="Instagram mempelai pria"
                      placeholder="@instagram"
                      value={inv.groom_instagram}
                      onChange={(e) =>
                        updateInv({ groom_instagram: e.target.value })
                      }
                      className="form-input"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="dash-bride-name">
                    Nama lengkap &amp; panggilan mempelai wanita
                  </label>
                  <div className="dashboard-form-row-2-1">
                    <input
                      id="dash-bride-name"
                      type="text"
                      placeholder="Nama lengkap mempelai wanita"
                      value={inv.bride_name}
                      onChange={(e) => updateInv({ bride_name: e.target.value })}
                      className="form-input"
                    />
                    <input
                      type="text"
                      aria-label="Nama panggilan mempelai wanita"
                      placeholder="Panggilan"
                      value={inv.bride_nickname}
                      onChange={(e) =>
                        updateInv({ bride_nickname: e.target.value })
                      }
                      className="form-input"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="dash-bride-parents">
                    Orang tua &amp; Instagram mempelai wanita
                  </label>
                  <div className="dashboard-form-row-2-1">
                    <input
                      id="dash-bride-parents"
                      type="text"
                      placeholder="Nama orang tua mempelai wanita"
                      value={inv.bride_parents}
                      onChange={(e) =>
                        updateInv({ bride_parents: e.target.value })
                      }
                      className="form-input"
                    />
                    <input
                      type="text"
                      aria-label="Instagram mempelai wanita"
                      placeholder="@instagram"
                      value={inv.bride_instagram}
                      onChange={(e) =>
                        updateInv({ bride_instagram: e.target.value })
                      }
                      className="form-input"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="dash-wedding-date">
                    Tanggal pernikahan &amp; busana tamu
                  </label>
                  <div className="dashboard-form-row-2">
                    <input
                      id="dash-wedding-date"
                      type="date"
                      value={inv.wedding_date}
                      onChange={(e) => updateInv({ wedding_date: e.target.value })}
                      className="form-input"
                    />
                    <input
                      type="text"
                      aria-label="Anjuran busana tamu"
                      placeholder="Dress code"
                      value={inv.dress_code}
                      onChange={(e) => updateInv({ dress_code: e.target.value })}
                      className="form-input"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Rangkaian acara</label>
                  {bundle.events.map((ev, idx) => (
                    <div key={ev.id} className="dashboard-event-card">
                      <div className="dashboard-form-row-3">
                        <input
                          type="text"
                          aria-label={`Nama acara ${idx + 1}`}
                          placeholder="Nama acara"
                          value={ev.title}
                          onChange={(e) => {
                            const next = [...bundle.events];
                            next[idx] = { ...ev, title: e.target.value };
                            setBundle({ ...bundle, events: next });
                          }}
                          className="form-input"
                        />
                        <input
                          type="text"
                          aria-label={`Jam mulai acara ${idx + 1}`}
                          placeholder="Mulai (08:30 WIB)"
                          value={ev.start_time}
                          onChange={(e) => {
                            const next = [...bundle.events];
                            next[idx] = { ...ev, start_time: e.target.value };
                            setBundle({ ...bundle, events: next });
                          }}
                          className="form-input"
                        />
                        <input
                          type="text"
                          aria-label={`Jam selesai acara ${idx + 1}`}
                          placeholder="Selesai (10:30 WIB)"
                          value={ev.end_time}
                          onChange={(e) => {
                            const next = [...bundle.events];
                            next[idx] = { ...ev, end_time: e.target.value };
                            setBundle({ ...bundle, events: next });
                          }}
                          className="form-input"
                        />
                      </div>
                      <div className="dashboard-form-row-2">
                        <input
                          type="text"
                          aria-label={`Nama tempat acara ${idx + 1}`}
                          placeholder="Nama tempat"
                          value={ev.venue_name}
                          onChange={(e) => {
                            const next = [...bundle.events];
                            next[idx] = { ...ev, venue_name: e.target.value };
                            setBundle({ ...bundle, events: next });
                          }}
                          className="form-input"
                        />
                        <input
                          type="text"
                          aria-label={`Tautan peta acara ${idx + 1}`}
                          placeholder="Tautan Google Maps"
                          value={ev.map_url}
                          onChange={(e) => {
                            const next = [...bundle.events];
                            next[idx] = { ...ev, map_url: e.target.value };
                            setBundle({ ...bundle, events: next });
                          }}
                          className="form-input"
                        />
                      </div>
                      <input
                        type="text"
                        aria-label={`Alamat lengkap acara ${idx + 1}`}
                        placeholder="Alamat lengkap"
                        value={ev.address}
                        onChange={(e) => {
                          const next = [...bundle.events];
                          next[idx] = { ...ev, address: e.target.value };
                          setBundle({ ...bundle, events: next });
                        }}
                        className="form-input"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                <div className="form-group">
                  <label htmlFor="dash-opening-quote">Kutipan / doa pembuka</label>
                  <textarea
                    id="dash-opening-quote"
                    rows={3}
                    value={inv.opening_quote}
                    onChange={(e) => updateInv({ opening_quote: e.target.value })}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label>Kisah cinta</label>
                  {bundle.love_stories.map((st, idx) => (
                    <div
                      key={st.id}
                      className="dashboard-form-row-3 dashboard-story-row"
                    >
                      <input
                        type="text"
                        aria-label={`Periode kisah ${idx + 1}`}
                        placeholder="Tahun/Bulan"
                        value={st.period}
                        onChange={(e) => {
                          const next = [...bundle.love_stories];
                          next[idx] = { ...st, period: e.target.value };
                          setBundle({ ...bundle, love_stories: next });
                        }}
                        className="form-input"
                      />
                      <input
                        type="text"
                        aria-label={`Judul kisah ${idx + 1}`}
                        placeholder="Judul momen"
                        value={st.title}
                        onChange={(e) => {
                          const next = [...bundle.love_stories];
                          next[idx] = { ...st, title: e.target.value };
                          setBundle({ ...bundle, love_stories: next });
                        }}
                        className="form-input"
                      />
                      <input
                        type="text"
                        aria-label={`Cerita kisah ${idx + 1}`}
                        placeholder="Cerita singkat"
                        value={st.story}
                        onChange={(e) => {
                          const next = [...bundle.love_stories];
                          next[idx] = { ...st, story: e.target.value };
                          setBundle({ ...bundle, love_stories: next });
                        }}
                        className="form-input"
                      />
                    </div>
                  ))}
                </div>

                <div className="form-group">
                  <label>Rekening amplop digital &amp; alamat kado</label>
                  {bundle.gift_accounts.map((g, idx) => (
                    <div
                      key={g.id}
                      className="dashboard-form-row-3 dashboard-gift-row"
                    >
                      <input
                        type="text"
                        aria-label={`Nama bank ${idx + 1}`}
                        placeholder="Nama bank"
                        value={g.bank_name}
                        onChange={(e) => {
                          const next = [...bundle.gift_accounts];
                          next[idx] = { ...g, bank_name: e.target.value };
                          setBundle({ ...bundle, gift_accounts: next });
                        }}
                        className="form-input"
                      />
                      <input
                        type="text"
                        aria-label={`Nomor rekening ${idx + 1}`}
                        placeholder="Nomor rekening"
                        value={g.account_number}
                        onChange={(e) => {
                          const next = [...bundle.gift_accounts];
                          next[idx] = { ...g, account_number: e.target.value };
                          setBundle({ ...bundle, gift_accounts: next });
                        }}
                        className="form-input"
                      />
                      <input
                        type="text"
                        aria-label={`Nama pemilik rekening ${idx + 1}`}
                        placeholder="Atas nama"
                        value={g.account_holder}
                        onChange={(e) => {
                          const next = [...bundle.gift_accounts];
                          next[idx] = { ...g, account_holder: e.target.value };
                          setBundle({ ...bundle, gift_accounts: next });
                        }}
                        className="form-input"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step === 4 && (
              <div>
                <div className="form-group">
                  <label htmlFor="dash-new-guest">Tautan untuk tamu</label>
                  <div className="dashboard-guest-add-row">
                    <input
                      id="dash-new-guest"
                      ref={guestNameInputRef}
                      type="text"
                      placeholder="Contoh: Bpk. Andi & Ibu"
                      value={newGuestName}
                      onChange={(e) => setNewGuestName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddGuest();
                        }
                      }}
                      className="form-input"
                    />
                    <button
                      type="button"
                      className="dash-btn-secondary dashboard-guest-add-btn"
                      onClick={handleAddGuest}
                    >
                      Tambah
                    </button>
                  </div>
                </div>

                {!user && (
                  <div className="dashboard-draft-hint">
                    Masuk dan terbitkan undangan untuk membagikan tautan
                  </div>
                )}

                {isDraftOrNewAccount && (
                  <div className="dashboard-draft-hint">
                    Terbitkan undangan untuk membagikan tautan
                  </div>
                )}

                {isPublished && inv.slug.trim() !== savedMeta?.slug && (
                  <div className="dashboard-draft-hint">
                    Tautan tamu memakai alamat tersimpan (/u/{savedMeta?.slug})
                    sampai undangan diperbarui.
                  </div>
                )}

                <div className="dashboard-guest-list">
                  {bundle.guests.map((gst) => {
                    const shareLink = canSharePublicLinks
                      ? buildPublicInvitationUrl(activeShareSlug, gst.name)
                      : "";
                    const menuOpen = openGuestMenuId === gst.id;
                    const menuId = `guest-menu-${gst.id}`;
                    return (
                      <div key={gst.id} className="dashboard-guest-row">
                        <div className="dashboard-guest-name">{gst.name}</div>
                        <div
                          className="dashboard-guest-menu-wrap"
                          ref={(el) => {
                            guestMenuWrapRefs.current.set(gst.id, el);
                          }}
                        >
                          <button
                            ref={(el) => {
                              guestMenuBtnRefs.current.set(gst.id, el);
                            }}
                            type="button"
                            className="dashboard-guest-menu-btn"
                            aria-label={`Opsi untuk ${gst.name}`}
                            aria-expanded={menuOpen}
                            aria-controls={menuId}
                            onClick={() =>
                              setOpenGuestMenuId(menuOpen ? null : gst.id)
                            }
                          >
                            ⋯
                          </button>
                          {menuOpen && (
                            <div
                              id={menuId}
                              className="dashboard-guest-menu-popover"
                            >
                              <button
                                type="button"
                                className="dashboard-guest-menu-item-danger"
                                onClick={() => handleDeleteGuest(gst.id)}
                              >
                                Hapus tamu
                              </button>
                            </div>
                          )}
                        </div>
                        {canSharePublicLinks && (
                          <>
                            <div className="dashboard-guest-link">
                              {shareLink}
                            </div>
                            <a
                              href={`https://wa.me/?text=${encodeURIComponent(
                                `Kepada Yth. ${gst.name}, kami mengundang Anda ke pernikahan ${inv.bride_nickname} & ${inv.groom_nickname}: ${shareLink}`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="dash-btn-secondary dashboard-guest-send"
                            >
                              Kirim WhatsApp
                            </a>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>

                {bundle.rsvps.length > 0 && (
                  <div className="form-group">
                    <label>Ucapan &amp; RSVP ({bundle.rsvps.length})</label>
                    <div className="dashboard-rsvp-list">
                      {bundle.rsvps.map((r) => (
                        <div key={r.id} className="dashboard-rsvp-row">
                          <span className="dashboard-rsvp-copy">
                            <strong>{r.guest_name}</strong> ({r.attendance},{" "}
                            {r.pax} pax): “{r.message}”
                          </span>
                          <button
                            type="button"
                            className="dash-btn-secondary"
                            onClick={() => void handleDeleteRsvp(r.id)}
                          >
                            Hapus
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </fieldset>

          <div className="dashboard-editor-footer">
            {!user ? (
              <>
                <span className="dashboard-footer-note">
                  Masuk atau daftar akun untuk menyimpan draf dan menerbitkan
                  undangan.
                </span>
                <button
                  type="button"
                  className="dash-btn-secondary"
                  onClick={focusAuthForm}
                >
                  Masuk / Daftar
                </button>
              </>
            ) : isDraftOrNewAccount ? (
              <>
                <span className="dashboard-footer-note">
                  {statusBanner
                    ? statusBanner.text
                    : "Draf bersifat privat dan belum bisa diakses tamu."}
                </span>
                <button
                  type="button"
                  className="dash-btn-secondary"
                  disabled={saveBlocked}
                  onClick={() => void handleSave("draft")}
                >
                  {draftActionLabel}
                </button>
              </>
            ) : (
              <span className="dashboard-footer-note">
                {statusBanner
                  ? statusBanner.text
                  : `Undangan terbit di /u/${savedMeta?.slug}. Tekan Perbarui undangan setelah mengubah isi.`}
              </span>
            )}
          </div>
        </div>

        {/* RIGHT: REAL-TIME RPG INVITATION PREVIEW */}
        <div
          className={`dashboard-preview-pane${
            hidePreviewPane ? " dashboard-pane-hidden" : ""
          }`}
          hidden={hidePreviewPane}
        >
          <div className="dashboard-preview-heading">Pratinjau undangan</div>
          <InvitationPlayer
            bundle={bundle}
            guestName={bundle.guests[0]?.name || "Tamu Kehormatan"}
            compact
          />
        </div>
      </div>
    </div>
  );
};
