import React, { useCallback, useEffect, useRef, useState } from "react";
import { InvitationPlayer } from "../components/rpg/InvitationPlayer";
import { DEMO_BUNDLE } from "../db/seed";
import {
  ATTIRE_OPTIONS,
  PET_OPTIONS,
  VENUE_OPTIONS,
  getAssetMeta,
} from "../lib/assets";
import { deriveCoupleSlug, deriveNickname } from "../lib/couple-autofill";
import type {
  AttireStyle,
  CompanionPetKey,
  EventItem,
  GiftAccountItem,
  InvitationBundle,
  LoveStoryItem,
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

const PRESET_ONLY_KEYS = new Set([
  "venue_bg",
  "attire_style",
  "companion_pet",
  "music_theme",
]);

function checkMobileViewport(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(max-width: 980px)").matches;
  }
  return window.innerWidth <= 980;
}

function createBlankStarterBundle(
  presets?: Pick<
    InvitationBundle["invitation"],
    "venue_bg" | "attire_style" | "companion_pet" | "music_theme"
  >,
  slug = ""
): InvitationBundle {
  return {
    invitation: {
      ...DEMO_BUNDLE.invitation,
      ...(presets ?? {}),
      id: "",
      user_id: "",
      slug,
      status: "draft",
      groom_name: "",
      groom_nickname: "",
      groom_parents: "",
      groom_instagram: "",
      groom_photo_url: null,
      bride_name: "",
      bride_nickname: "",
      bride_parents: "",
      bride_instagram: "",
      bride_photo_url: null,
      wedding_date: "2026-12-20",
      opening_quote: "",
      dress_code: "",
      livestream_url: null,
      shuttle_info: null,
      published_at: null,
      views_count: 0,
    },
    events: [
      {
        id: "evt-new-1",
        invitation_id: "",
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
    gallery_photos: [],
    gift_accounts: [],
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
  const [showOptionalCoupleDetails, setShowOptionalCoupleDetails] = useState(false);
  const [draftShippingAddress, setDraftShippingAddress] = useState("");

  const sessionEpochRef = useRef(0);
  const bundleSourceRef = useRef<"demo" | "account">("demo");
  const pendingRecoveryRef = useRef<PendingAuthRecovery | null>(null);
  const loadAbortRef = useRef<AbortController | null>(null);
  const saveAbortRef = useRef<AbortController | null>(null);

  const hasEditedContentRef = useRef(false);
  const hasEditedSlugRef = useRef(false);
  const brideNickTouchedRef = useRef(false);
  const groomNickTouchedRef = useRef(false);
  const slugTouchedRef = useRef(false);
  const lastAutoSlugRef = useRef("");
  const editScrollYRef = useRef(0);
  const prevMobilePaneRef = useRef<"edit" | "preview">("edit");
  const pendingFocusRef = useRef<"slug" | "email" | null>(null);
  const slugInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const guestNameInputRef = useRef<HTMLInputElement | null>(null);
  const guestMenuBtnRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const guestMenuWrapRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());

  const resetContentTracking = useCallback((keepSlugEdited = false) => {
    hasEditedContentRef.current = false;
    hasEditedSlugRef.current = keepSlugEdited;
    brideNickTouchedRef.current = false;
    groomNickTouchedRef.current = false;
    slugTouchedRef.current = keepSlugEdited;
    lastAutoSlugRef.current = "";
  }, []);

  const syncTrackingFromSaved = useCallback((savedBundle: InvitationBundle) => {
    hasEditedContentRef.current = false;
    hasEditedSlugRef.current = false;
    brideNickTouchedRef.current = Boolean(savedBundle.invitation.bride_nickname.trim());
    groomNickTouchedRef.current = Boolean(savedBundle.invitation.groom_nickname.trim());
    slugTouchedRef.current = Boolean(savedBundle.invitation.slug.trim());
    lastAutoSlugRef.current = "";
  }, []);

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
          setDraftShippingAddress(
            recovery.bundle.gift_accounts[0]?.shipping_address ?? ""
          );
          if (recovery.savedMeta) {
            slugTouchedRef.current = true;
          }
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
        setDraftShippingAddress(
          fullBundle.gift_accounts[0]?.shipping_address ?? ""
        );
        syncTrackingFromSaved(fullBundle);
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
          setDraftShippingAddress(
            recovery.bundle.gift_accounts[0]?.shipping_address ?? ""
          );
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
          setDraftShippingAddress("");
          setShowOptionalCoupleDetails(false);
          resetContentTracking(false);
        } else if (!hasEditedContentRef.current) {
          const keepSlug = hasEditedSlugRef.current;
          setBundle((prev) =>
            createBlankStarterBundle(
              {
                venue_bg: prev.invitation.venue_bg,
                attire_style: prev.invitation.attire_style,
                companion_pet: prev.invitation.companion_pet,
                music_theme: prev.invitation.music_theme,
              },
              keepSlug ? prev.invitation.slug : ""
            )
          );
          setDraftShippingAddress("");
          setShowOptionalCoupleDetails(false);
          resetContentTracking(keepSlug);
        } else {
          setBundle((prev) => {
            const keepAutoSlug =
              lastAutoSlugRef.current !== "" &&
              prev.invitation.slug === lastAutoSlugRef.current;
            const nextSlug =
              hasEditedSlugRef.current || keepAutoSlug ? prev.invitation.slug : "";
            if (!hasEditedSlugRef.current && !keepAutoSlug) {
              slugTouchedRef.current = false;
              lastAutoSlugRef.current = "";
            }
            return {
              ...prev,
              invitation: {
                ...prev.invitation,
                id: "",
                status: "draft",
                slug: nextSlug,
              },
            };
          });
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
  }, [resetContentTracking, syncTrackingFromSaved]);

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
    resetContentTracking(false);
    setShowOptionalCoupleDetails(false);
    setDraftShippingAddress("");
    setStatusBanner(null);
    setFailedSaveTarget(null);
    setNewGuestName("");
    setOpenGuestMenuId(null);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  };

  const updateInv = (patch: Partial<InvitationBundle["invitation"]>) => {
    if ("slug" in patch) {
      hasEditedSlugRef.current = true;
      slugTouchedRef.current = true;
    }
    if (
      Object.keys(patch).some(
        (k) => k !== "slug" && !PRESET_ONLY_KEYS.has(k)
      )
    ) {
      hasEditedContentRef.current = true;
    }
    setBundle((prev) => ({
      ...prev,
      invitation: { ...prev.invitation, ...patch },
    }));
  };

  const handleResetToBlank = () => {
    resetContentTracking(false);
    setShowOptionalCoupleDetails(false);
    setDraftShippingAddress("");
    setBundle((prev) =>
      createBlankStarterBundle({
        venue_bg: prev.invitation.venue_bg,
        attire_style: prev.invitation.attire_style,
        companion_pet: prev.invitation.companion_pet,
        music_theme: prev.invitation.music_theme,
      })
    );
  };

  const handleCoupleNameChange = (side: "bride" | "groom", fullName: string) => {
    hasEditedContentRef.current = true;
    const prevAutoSlug = lastAutoSlugRef.current;
    setBundle((prev) => {
      const curr = prev.invitation;
      const nextBrideName = side === "bride" ? fullName : curr.bride_name;
      const nextGroomName = side === "groom" ? fullName : curr.groom_name;
      const nextBrideNick =
        side === "bride" && !brideNickTouchedRef.current
          ? deriveNickname(fullName)
          : curr.bride_nickname;
      const nextGroomNick =
        side === "groom" && !groomNickTouchedRef.current
          ? deriveNickname(fullName)
          : curr.groom_nickname;

      const canAutoSlug =
        !slugTouchedRef.current &&
        !savedMeta &&
        (curr.slug === "" || curr.slug === prevAutoSlug);
      const nextSlug = canAutoSlug
        ? deriveCoupleSlug(nextBrideNick, nextGroomNick)
        : curr.slug;
      if (canAutoSlug) {
        lastAutoSlugRef.current = nextSlug;
      }

      return {
        ...prev,
        invitation: {
          ...curr,
          bride_name: nextBrideName,
          bride_nickname: nextBrideNick,
          groom_name: nextGroomName,
          groom_nickname: nextGroomNick,
          slug: nextSlug,
        },
      };
    });
  };

  const handleCoupleNicknameChange = (
    side: "bride" | "groom",
    nickname: string
  ) => {
    hasEditedContentRef.current = true;
    if (side === "bride") {
      brideNickTouchedRef.current = true;
    } else {
      groomNickTouchedRef.current = true;
    }
    const prevAutoSlug = lastAutoSlugRef.current;
    setBundle((prev) => {
      const curr = prev.invitation;
      const nextBrideNick = side === "bride" ? nickname : curr.bride_nickname;
      const nextGroomNick = side === "groom" ? nickname : curr.groom_nickname;
      const shouldSyncAutoSlug =
        !slugTouchedRef.current &&
        !savedMeta &&
        prevAutoSlug !== "" &&
        curr.slug === prevAutoSlug;
      const nextSlug = shouldSyncAutoSlug
        ? deriveCoupleSlug(nextBrideNick, nextGroomNick)
        : curr.slug;
      if (shouldSyncAutoSlug) {
        lastAutoSlugRef.current = nextSlug;
      }
      return {
        ...prev,
        invitation: {
          ...curr,
          bride_nickname: nextBrideNick,
          groom_nickname: nextGroomNick,
          slug: nextSlug,
        },
      };
    });
  };

  const handleWeddingDateChange = (nextDate: string) => {
    hasEditedContentRef.current = true;
    setBundle((prev) => {
      const prevDate = prev.invitation.wedding_date;
      return {
        ...prev,
        invitation: { ...prev.invitation, wedding_date: nextDate },
        events: prev.events.map((ev) =>
          ev.event_date === prevDate || !ev.event_date
            ? { ...ev, event_date: nextDate }
            : ev
        ),
      };
    });
  };

  const handleEventFieldChange = (idx: number, patch: Partial<EventItem>) => {
    hasEditedContentRef.current = true;
    setBundle((prev) => ({
      ...prev,
      events: prev.events.map((ev, i) => (i === idx ? { ...ev, ...patch } : ev)),
    }));
  };

  const handleAddEvent = () => {
    hasEditedContentRef.current = true;
    setBundle((prev) => ({
      ...prev,
      events: [
        ...prev.events,
        {
          id: `evt-new-${Date.now()}-${prev.events.length}`,
          invitation_id: prev.invitation.id,
          title: prev.events.length === 0 ? "Akad / Pemberkatan" : "Resepsi",
          event_date: prev.invitation.wedding_date || "2026-12-20",
          start_time: prev.events.length === 0 ? "09:00 WIB" : "11:00 WIB",
          end_time: "",
          venue_name: "",
          address: "",
          map_url: "",
          sort_order: prev.events.length,
        },
      ],
    }));
  };

  const handleRemoveEvent = (idx: number) => {
    hasEditedContentRef.current = true;
    setBundle((prev) => ({
      ...prev,
      events: prev.events
        .filter((_, i) => i !== idx)
        .map((ev, i) => ({ ...ev, sort_order: i })),
    }));
  };

  const handleStoryFieldChange = (
    idx: number,
    patch: Partial<LoveStoryItem>
  ) => {
    hasEditedContentRef.current = true;
    setBundle((prev) => ({
      ...prev,
      love_stories: prev.love_stories.map((st, i) =>
        i === idx ? { ...st, ...patch } : st
      ),
    }));
  };

  const handleAddLoveStory = () => {
    hasEditedContentRef.current = true;
    setBundle((prev) => ({
      ...prev,
      love_stories: [
        ...prev.love_stories,
        {
          id: `ls-new-${Date.now()}-${prev.love_stories.length}`,
          invitation_id: prev.invitation.id,
          period: "",
          title: "",
          story: "",
          sort_order: prev.love_stories.length,
        },
      ],
    }));
  };

  const handleRemoveLoveStory = (idx: number) => {
    hasEditedContentRef.current = true;
    setBundle((prev) => ({
      ...prev,
      love_stories: prev.love_stories
        .filter((_, i) => i !== idx)
        .map((st, i) => ({ ...st, sort_order: i })),
    }));
  };

  const handleGiftFieldChange = (
    idx: number,
    patch: Partial<GiftAccountItem>
  ) => {
    hasEditedContentRef.current = true;
    setBundle((prev) => ({
      ...prev,
      gift_accounts: prev.gift_accounts.map((g, i) =>
        i === idx ? { ...g, ...patch } : g
      ),
    }));
  };

  const handleShippingAddressChange = (nextVal: string) => {
    hasEditedContentRef.current = true;
    setDraftShippingAddress(nextVal);
    const normalizedAddress = nextVal ? nextVal : null;
    setBundle((prev) => {
      if (prev.gift_accounts.length === 0) return prev;
      return {
        ...prev,
        gift_accounts: prev.gift_accounts.map((g) => ({
          ...g,
          shipping_address: normalizedAddress,
        })),
      };
    });
  };

  const handleAddGiftAccount = () => {
    hasEditedContentRef.current = true;
    setBundle((prev) => ({
      ...prev,
      gift_accounts: [
        ...prev.gift_accounts,
        {
          id: `gift-new-${Date.now()}-${prev.gift_accounts.length}`,
          invitation_id: prev.invitation.id,
          bank_name: "",
          account_number: "",
          account_holder: "",
          qris_url: null,
          shipping_address:
            prev.gift_accounts.length === 0
              ? draftShippingAddress.trim()
                ? draftShippingAddress
                : null
              : prev.gift_accounts[0]?.shipping_address ?? null,
          sort_order: prev.gift_accounts.length,
        },
      ],
    }));
  };

  const handleRemoveGiftAccount = (idx: number) => {
    hasEditedContentRef.current = true;
    setBundle((prev) => {
      const remaining = prev.gift_accounts
        .filter((_, i) => i !== idx)
        .map((g, i) => ({ ...g, sort_order: i }));
      if (remaining.length > 0 && idx === 0) {
        remaining[0] = {
          ...remaining[0],
          shipping_address: prev.gift_accounts[0]?.shipping_address ?? null,
        };
      }
      return { ...prev, gift_accounts: remaining };
    });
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
        if (saved.gift_accounts.length > 0) {
          setDraftShippingAddress(
            saved.gift_accounts[0]?.shipping_address ?? ""
          );
        }
        syncTrackingFromSaved(saved);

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
  const shippingAddressValue =
    bundle.gift_accounts.length > 0
      ? bundle.gift_accounts[0].shipping_address ?? ""
      : draftShippingAddress;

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
                {!savedMeta && (
                  <div className="dashboard-section-header dashboard-starter-bar">
                    <span className="dashboard-field-hint">
                      Kamu bisa mengedit langsung atau mulai dengan formulir kosong.
                    </span>
                    <button
                      type="button"
                      className="dash-btn-secondary dashboard-reset-btn"
                      onClick={handleResetToBlank}
                    >
                      Mulai dari kosong
                    </button>
                  </div>
                )}

                <div className="form-group">
                  <label htmlFor="dash-bride-name">
                    Mempelai wanita (nama lengkap &amp; panggilan)
                  </label>
                  <div className="dashboard-form-row-2-1">
                    <input
                      id="dash-bride-name"
                      type="text"
                      aria-label="Nama lengkap mempelai wanita"
                      placeholder="Nama lengkap mempelai wanita"
                      value={inv.bride_name}
                      onChange={(e) =>
                        handleCoupleNameChange("bride", e.target.value)
                      }
                      className="form-input"
                    />
                    <input
                      type="text"
                      aria-label="Nama panggilan mempelai wanita"
                      placeholder="Panggilan"
                      value={inv.bride_nickname}
                      onChange={(e) =>
                        handleCoupleNicknameChange("bride", e.target.value)
                      }
                      className="form-input"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="dash-groom-name">
                    Mempelai pria (nama lengkap &amp; panggilan)
                  </label>
                  <div className="dashboard-form-row-2-1">
                    <input
                      id="dash-groom-name"
                      type="text"
                      aria-label="Nama lengkap mempelai pria"
                      placeholder="Nama lengkap mempelai pria"
                      value={inv.groom_name}
                      onChange={(e) =>
                        handleCoupleNameChange("groom", e.target.value)
                      }
                      className="form-input"
                    />
                    <input
                      type="text"
                      aria-label="Nama panggilan mempelai pria"
                      placeholder="Panggilan"
                      value={inv.groom_nickname}
                      onChange={(e) =>
                        handleCoupleNicknameChange("groom", e.target.value)
                      }
                      className="form-input"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="dash-wedding-date">Tanggal pernikahan</label>
                  <input
                    id="dash-wedding-date"
                    type="date"
                    value={inv.wedding_date}
                    onChange={(e) => handleWeddingDateChange(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <button
                    type="button"
                    className="dashboard-toggle-btn"
                    aria-expanded={showOptionalCoupleDetails}
                    aria-controls="dash-optional-couple-details"
                    onClick={() =>
                      setShowOptionalCoupleDetails((prev) => !prev)
                    }
                  >
                    {showOptionalCoupleDetails
                      ? "Sembunyikan orang tua & detail"
                      : "+ Tambah orang tua & detail"}
                  </button>
                </div>

                {showOptionalCoupleDetails && (
                  <div
                    id="dash-optional-couple-details"
                    className="dashboard-optional-panel"
                  >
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
                      <label htmlFor="dash-dress-code">
                        Anjuran busana tamu (opsional)
                      </label>
                      <input
                        id="dash-dress-code"
                        type="text"
                        aria-label="Anjuran busana tamu"
                        placeholder="Contoh: Batik / Kebaya Nusantara"
                        value={inv.dress_code}
                        onChange={(e) =>
                          updateInv({ dress_code: e.target.value })
                        }
                        className="form-input"
                      />
                    </div>
                  </div>
                )}

                <div className="form-group">
                  <div className="dashboard-section-header">
                    <label>Rangkaian acara</label>
                  </div>
                  {bundle.events.length === 0 ? (
                    <p className="dashboard-empty-note">
                      Belum ada rangkaian acara. Tambahkan acara jika ingin menampilkan jadwal.
                    </p>
                  ) : (
                    bundle.events.map((ev, idx) => (
                      <div key={ev.id} className="dashboard-event-card">
                        <div className="dashboard-card-head">
                          <span className="dashboard-card-title">
                            Acara {idx + 1}
                          </span>
                          {bundle.events.length > 1 && (
                            <button
                              type="button"
                              className="dashboard-btn-link-danger"
                              onClick={() => handleRemoveEvent(idx)}
                            >
                              Hapus acara
                            </button>
                          )}
                        </div>
                        <div className="dashboard-form-row-3">
                          <input
                            type="text"
                            aria-label={`Nama acara ${idx + 1}`}
                            placeholder="Nama acara"
                            value={ev.title}
                            onChange={(e) =>
                              handleEventFieldChange(idx, {
                                title: e.target.value,
                              })
                            }
                            className="form-input"
                          />
                          <input
                            type="text"
                            aria-label={`Jam mulai acara ${idx + 1}`}
                            placeholder="Mulai (08:30 WIB)"
                            value={ev.start_time}
                            onChange={(e) =>
                              handleEventFieldChange(idx, {
                                start_time: e.target.value,
                              })
                            }
                            className="form-input"
                          />
                          <input
                            type="text"
                            aria-label={`Jam selesai acara ${idx + 1}`}
                            placeholder="Selesai (opsional)"
                            value={ev.end_time}
                            onChange={(e) =>
                              handleEventFieldChange(idx, {
                                end_time: e.target.value,
                              })
                            }
                            className="form-input"
                          />
                        </div>
                        <div className="dashboard-form-row-2">
                          <input
                            type="text"
                            aria-label={`Nama tempat acara ${idx + 1}`}
                            placeholder="Nama tempat"
                            value={ev.venue_name}
                            onChange={(e) =>
                              handleEventFieldChange(idx, {
                                venue_name: e.target.value,
                              })
                            }
                            className="form-input"
                          />
                          <input
                            type="text"
                            aria-label={`Tautan peta acara ${idx + 1}`}
                            placeholder="Tautan Google Maps"
                            value={ev.map_url}
                            onChange={(e) =>
                              handleEventFieldChange(idx, {
                                map_url: e.target.value,
                              })
                            }
                            className="form-input"
                          />
                        </div>
                        <input
                          type="text"
                          aria-label={`Alamat lengkap acara ${idx + 1}`}
                          placeholder="Alamat lengkap"
                          value={ev.address}
                          onChange={(e) =>
                            handleEventFieldChange(idx, {
                              address: e.target.value,
                            })
                          }
                          className="form-input"
                        />
                      </div>
                    ))
                  )}
                  <button
                    type="button"
                    className="dash-btn-secondary dashboard-add-btn"
                    onClick={handleAddEvent}
                  >
                    + Tambah acara
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                <div className="form-group">
                  <label htmlFor="dash-opening-quote">
                    Kutipan / doa pembuka (opsional)
                  </label>
                  <textarea
                    id="dash-opening-quote"
                    rows={3}
                    placeholder="Kosongkan jika tidak ingin menampilkan kutipan pembuka"
                    value={inv.opening_quote}
                    onChange={(e) => updateInv({ opening_quote: e.target.value })}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <div className="dashboard-section-header">
                    <label>Kisah cinta (opsional)</label>
                    <button
                      type="button"
                      className="dash-btn-secondary dashboard-add-btn"
                      onClick={handleAddLoveStory}
                    >
                      + Tambah kisah
                    </button>
                  </div>
                  {bundle.love_stories.length === 0 ? (
                    <p className="dashboard-empty-note">
                      Belum ada kisah cinta. Jika dikosongkan, babak Kisah disembunyikan di undangan.
                    </p>
                  ) : (
                    bundle.love_stories.map((st, idx) => (
                      <div key={st.id} className="dashboard-event-card">
                        <div className="dashboard-card-head">
                          <span className="dashboard-card-title">
                            Kisah {idx + 1}
                          </span>
                          <button
                            type="button"
                            className="dashboard-btn-link-danger"
                            onClick={() => handleRemoveLoveStory(idx)}
                          >
                            Hapus kisah
                          </button>
                        </div>
                        <div className="dashboard-form-row-3 dashboard-story-row">
                          <input
                            type="text"
                            aria-label={`Periode kisah ${idx + 1}`}
                            placeholder="Tahun/Bulan"
                            value={st.period}
                            onChange={(e) =>
                              handleStoryFieldChange(idx, {
                                period: e.target.value,
                              })
                            }
                            className="form-input"
                          />
                          <input
                            type="text"
                            aria-label={`Judul kisah ${idx + 1}`}
                            placeholder="Judul momen"
                            value={st.title}
                            onChange={(e) =>
                              handleStoryFieldChange(idx, {
                                title: e.target.value,
                              })
                            }
                            className="form-input"
                          />
                          <input
                            type="text"
                            aria-label={`Cerita kisah ${idx + 1}`}
                            placeholder="Cerita singkat"
                            value={st.story}
                            onChange={(e) =>
                              handleStoryFieldChange(idx, {
                                story: e.target.value,
                              })
                            }
                            className="form-input"
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="form-group">
                  <div className="dashboard-section-header">
                    <label>Rekening amplop digital (opsional)</label>
                    <button
                      type="button"
                      className="dash-btn-secondary dashboard-add-btn"
                      onClick={handleAddGiftAccount}
                    >
                      + Tambah rekening
                    </button>
                  </div>
                  {bundle.gift_accounts.length === 0 ? (
                    <p className="dashboard-empty-note">
                      Belum ada rekening amplop. Jika dikosongkan, babak Amplop disembunyikan di undangan.
                    </p>
                  ) : (
                    bundle.gift_accounts.map((g, idx) => (
                      <div key={g.id} className="dashboard-event-card">
                        <div className="dashboard-card-head">
                          <span className="dashboard-card-title">
                            Rekening {idx + 1}
                          </span>
                          <button
                            type="button"
                            className="dashboard-btn-link-danger"
                            onClick={() => handleRemoveGiftAccount(idx)}
                          >
                            Hapus rekening
                          </button>
                        </div>
                        <div className="dashboard-form-row-3 dashboard-gift-row">
                          <input
                            type="text"
                            aria-label={`Nama bank ${idx + 1}`}
                            placeholder="Nama bank"
                            value={g.bank_name}
                            onChange={(e) =>
                              handleGiftFieldChange(idx, {
                                bank_name: e.target.value,
                              })
                            }
                            className="form-input"
                          />
                          <input
                            type="text"
                            aria-label={`Nomor rekening ${idx + 1}`}
                            placeholder="Nomor rekening"
                            value={g.account_number}
                            onChange={(e) =>
                              handleGiftFieldChange(idx, {
                                account_number: e.target.value,
                              })
                            }
                            className="form-input"
                          />
                          <input
                            type="text"
                            aria-label={`Nama pemilik rekening ${idx + 1}`}
                            placeholder="Atas nama"
                            value={g.account_holder}
                            onChange={(e) =>
                              handleGiftFieldChange(idx, {
                                account_holder: e.target.value,
                              })
                            }
                            className="form-input"
                          />
                        </div>
                      </div>
                    ))
                  )}
                  <div className="dashboard-shipping-wrap">
                    <label htmlFor="dash-shipping-address">
                      Alamat kirim kado fisik (opsional)
                    </label>
                    <input
                      id="dash-shipping-address"
                      type="text"
                      placeholder="Alamat rumah untuk pengiriman kado fisik"
                      value={shippingAddressValue}
                      onChange={(e) =>
                        handleShippingAddressChange(e.target.value)
                      }
                      className="form-input"
                    />
                    {bundle.gift_accounts.length === 0 && (
                      <p className="dashboard-field-hint">
                        Tambahkan minimal 1 rekening agar alamat kirim kado ikut tersimpan dan tampil di menu Amplop.
                      </p>
                    )}
                  </div>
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
                                `Kepada Yth. ${gst.name}, kami mengundang Anda ke pernikahan ${brideNick || "Mempelai Wanita"} & ${groomNick || "Mempelai Pria"}: ${shareLink}`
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
