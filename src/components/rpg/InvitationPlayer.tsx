import React, { useEffect, useRef, useState } from "react";
import {
  QUEST_MAP_LOGICAL_H,
  QUEST_MAP_LOGICAL_W,
  QUEST_MAP_PINS,
  QUEST_MAP_WAYPOINTS,
  RpgDioramaCanvas,
  findNearestQuestZone,
  formatIndonesianDate,
  getActiveQuestZones,
  getChapterDialog,
  stepFreeRoamPosition,
  type FreeRoamState,
  type QuestMapDestination,
  type QuestMapZone,
} from "./RpgDioramaCanvas";
import { GUEST_AVATAR_OPTIONS, getAssetMeta } from "../../lib/assets";
import { sharedMusicBox } from "../../lib/audio";
import { sanitizeSafeUrl } from "../../server/slug";
import type { GuestAvatarKey, InvitationBundle, RsvpItem } from "../../types";

export interface InvitationPlayerProps {
  bundle: InvitationBundle;
  guestName?: string;
  onSubmitRsvp?: (payload: {
    guest_name: string;
    attendance: "hadir" | "tidak_hadir" | "ragu";
    pax: number;
    message: string;
    avatar_key: GuestAvatarKey;
  }) => Promise<RsvpItem | void>;
  compact?: boolean;
}

export const DOCK_ITEMS = [
  { chapter: 1, label: "Mempelai", icon: "icon_rings", title: "Mempelai" },
  { chapter: 2, label: "Acara", icon: "icon_calendar", title: "Jadwal Acara & Lokasi" },
  { chapter: 3, label: "Kisah", icon: "icon_story", title: "Kisah Kami" },
  { chapter: 4, label: "Galeri", icon: "icon_camera", title: "Galeri Foto" },
  { chapter: 5, label: "RSVP", icon: "icon_rsvp", title: "Buku Tamu & RSVP" },
  { chapter: 6, label: "Amplop", icon: "icon_gift", title: "Amplop Digital & Kado" },
] as const;

export function getVisibleDockItems(bundle: InvitationBundle) {
  return DOCK_ITEMS.filter((item) => {
    if (item.chapter === 2) return bundle.events.length > 0;
    if (item.chapter === 3) return bundle.love_stories.length > 0;
    if (item.chapter === 6) return bundle.gift_accounts.length > 0;
    return true;
  });
}

export const InvitationPlayer: React.FC<InvitationPlayerProps> = ({
  bundle,
  guestName = "Tamu Kehormatan",
  onSubmitRsvp,
  compact = false,
}) => {
  const [chapter, setChapter] = useState<number>(0);
  const [sceneMode, setSceneMode] = useState<"map" | "venue">("venue");
  const [activeZone, setActiveZone] = useState<QuestMapZone | null>(null);
  const [manualPos, setManualPos] = useState<FreeRoamState | null>(null);
  const [dpadVector, setDpadVector] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [wishIndex, setWishIndex] = useState<number>(0);
  const [openDetail, setOpenDetail] = useState<number | null>(null);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Record<string, boolean>>({});
  const [isChestOpen, setIsChestOpen] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<"ok" | "error" | null>(null);
  const [bgmOn, setBgmOn] = useState(false);

  // RSVP form draft state (persists when modal is closed)
  const [rsvpName, setRsvpName] = useState(guestName);
  const [attendance, setAttendance] = useState<"hadir" | "tidak_hadir" | "ragu">("hadir");
  const [pax, setPax] = useState(2);
  const [avatarKey, setAvatarKey] = useState<GuestAvatarKey>("guest_man_batik");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [rsvpError, setRsvpError] = useState<string | null>(null);
  const [rsvpSuccess, setRsvpSuccess] = useState<string | null>(null);
  const [localRsvps, setLocalRsvps] = useState<RsvpItem[]>(bundle.rsvps || []);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const thumbRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const pendingFocusPhotoIdRef = useRef<string | null>(null);
  const manualPosRef = useRef<FreeRoamState | null>(null);
  const activeZonesRef = useRef<QuestMapZone[]>([]);
  const holdTimerRef = useRef<number | null>(null);
  const heldDpadRef = useRef<boolean>(false);

  const inv = bundle.invitation;
  const photos = bundle.gallery_photos || [];

  useEffect(() => {
    setLocalRsvps(bundle.rsvps || []);
  }, [bundle.rsvps]);

  useEffect(() => {
    setSelectedPhotoId(null);
    setBrokenPhotoIds({});
  }, [inv.id]);

  useEffect(() => {
    setRsvpName(guestName);
  }, [guestName]);

  useEffect(() => {
    return () => {
      sharedMusicBox.stop();
    };
  }, []);

  const isModalOpen = compact ? selectedPhotoId !== null : openDetail !== null;

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (isModalOpen) {
      if (!dlg.open && typeof dlg.showModal === "function") {
        dlg.showModal();
      }
    } else if (dlg.open && typeof dlg.close === "function") {
      dlg.close();
    }
  }, [isModalOpen]);

  useEffect(() => {
    if (compact || !isModalOpen || typeof document === "undefined") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [compact, isModalOpen]);

  const restoreFocusToTrigger = () => {
    const target = lastTriggerRef.current;
    if (!target) return;
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => target.focus());
    } else {
      target.focus();
    }
  };

  const restoreFocusToThumb = (photoId: string) => {
    pendingFocusPhotoIdRef.current = photoId;
  };

  useEffect(() => {
    if (selectedPhotoId !== null || !pendingFocusPhotoIdRef.current) return;
    if (!compact && openDetail !== 4) return;
    const id = pendingFocusPhotoIdRef.current;
    pendingFocusPhotoIdRef.current = null;
    const thumb = thumbRefs.current.get(id);
    if (thumb) {
      thumb.focus();
    } else {
      restoreFocusToTrigger();
    }
  }, [selectedPhotoId, openDetail, compact]);

  const handleOpenInvitation = () => {
    setChapter(1);
    setSceneMode("map");
    manualPosRef.current = null;
    setManualPos(null);
    setDpadVector({ dx: 0, dy: 0 });
    setActiveZone(null);
    setOpenDetail(null);
    setSelectedPhotoId(null);
    sharedMusicBox.start(inv.music_theme, inv.music_url);
    setBgmOn(true);
  };

  const handleToggleSceneMode = () => {
    setSceneMode((prev) => (prev === "map" ? "venue" : "map"));
  };

  const handleToggleMusic = () => {
    const playing = sharedMusicBox.toggle(inv.music_theme, inv.music_url);
    setBgmOn(playing);
  };

  const handleOpenDetail = (
    targetChapter: number,
    triggerEl: HTMLElement | null
  ) => {
    lastTriggerRef.current = triggerEl;
    setChapter(targetChapter);
    setSelectedPhotoId(null);
    setOpenDetail(targetChapter);
  };

  const handleCloseModal = () => {
    setSelectedPhotoId(null);
    if (!compact) {
      setOpenDetail(null);
    }
    restoreFocusToTrigger();
  };

  const handleBackToGallery = () => {
    const prevId = selectedPhotoId;
    setSelectedPhotoId(null);
    if (prevId) {
      restoreFocusToThumb(prevId);
    }
  };

  const handleDialogCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    if (selectedPhotoId !== null) {
      handleBackToGallery();
      return;
    }
    handleCloseModal();
  };

  const handleDialogBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      handleCloseModal();
    }
  };

  const handleOpenPhoto = (photoId: string, triggerEl: HTMLElement | null) => {
    if (compact) {
      lastTriggerRef.current = triggerEl;
    }
    setSelectedPhotoId(photoId);
  };

  const handleCopyAccount = async (accNumber: string) => {
    setIsChestOpen(true);
    setCopiedAccount(accNumber);
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(accNumber);
        setCopyStatus("ok");
      } catch {
        setCopyStatus("error");
      }
    } else {
      setCopyStatus("ok");
    }
  };

  const handleRsvpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !rsvpName.trim()) return;
    setSubmitting(true);
    setRsvpError(null);
    setRsvpSuccess(null);
    try {
      const payload = {
        guest_name: rsvpName.trim(),
        attendance,
        pax,
        message: message.trim() || "Selamat berbahagia!",
        avatar_key: avatarKey,
      };
      const created = await onSubmitRsvp?.(payload);
      const newEntry: RsvpItem = created || {
        id: `local-${Date.now()}`,
        invitation_id: inv.id,
        ...payload,
        is_hidden: 0,
        created_at: new Date().toISOString(),
      };
      setLocalRsvps((prev) => [newEntry, ...prev]);
      setMessage("");
      setRsvpSuccess("Konfirmasi kehadiran berhasil dikirim.");
    } catch (err) {
      setRsvpError(err instanceof Error ? err.message : "Gagal mengirim RSVP.");
    } finally {
      setSubmitting(false);
    }
  };

  const visibleDockItems = getVisibleDockItems(bundle);
  const brideDisplay = inv.bride_nickname.trim() || "Mempelai Wanita";
  const groomDisplay = inv.groom_nickname.trim() || "Mempelai Pria";

  const nextChapter = () => {
    manualPosRef.current = null;
    setManualPos(null);
    setActiveZone(null);
    const chapters: number[] = visibleDockItems.map((d) => d.chapter);
    if (chapters.length === 0) {
      setChapter(1);
      return;
    }
    setChapter((prev) => {
      const idx = chapters.indexOf(prev);
      return idx >= 0 ? chapters[(idx + 1) % chapters.length] : chapters[0] ?? 1;
    });
  };

  const liveBundle: InvitationBundle = {
    ...bundle,
    rsvps: localRsvps,
  };

  const activeZones = getActiveQuestZones(liveBundle);
  manualPosRef.current = manualPos;
  activeZonesRef.current = activeZones;

  const handleCanvasManualPosChange = (pos: FreeRoamState) => {
    manualPosRef.current = pos;
    setManualPos(pos);
    setActiveZone(findNearestQuestZone(pos, activeZonesRef.current));
  };

  const handleDpadStep = (dx: number, dy: number) => {
    const base = manualPosRef.current ?? {
      x: QUEST_MAP_WAYPOINTS[0][0],
      y: QUEST_MAP_WAYPOINTS[0][1],
      walkDir: "walk_up" as const,
      moving: false,
    };
    const next = stepFreeRoamPosition(base, { dx, dy }, 14);
    manualPosRef.current = next;
    setManualPos(next);
    setActiveZone(findNearestQuestZone(next, activeZonesRef.current));
  };

  const startHoldDpad = (dx: number, dy: number) => {
    heldDpadRef.current = false;
    if (holdTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(holdTimerRef.current);
    }
    if (typeof window !== "undefined") {
      holdTimerRef.current = window.setTimeout(() => {
        heldDpadRef.current = true;
        setDpadVector({ dx, dy });
      }, 140);
    }
  };

  const stopHoldDpad = () => {
    if (holdTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setDpadVector({ dx: 0, dy: 0 });
    if (manualPosRef.current?.moving) {
      const stopped = { ...manualPosRef.current, moving: false };
      manualPosRef.current = stopped;
      setManualPos(stopped);
    }
  };

  const handlePinSelect = (
    targetChapter: number,
    triggerEl: HTMLElement | null
  ) => {
    manualPosRef.current = null;
    setManualPos(null);
    setDpadVector({ dx: 0, dy: 0 });
    setActiveZone(null);
    if (compact) {
      setChapter(targetChapter);
    } else {
      handleOpenDetail(targetChapter, triggerEl);
    }
  };

  const handleActionA = (triggerEl: HTMLElement | null) => {
    const targetChapter = activeZone ? activeZone.chapter : 5;
    if (compact) {
      setChapter(targetChapter);
    } else {
      handleOpenDetail(targetChapter, triggerEl);
    }
  };

  const handleActionB = (triggerEl: HTMLElement | null) => {
    const targetChapter = bundle.events.length > 0 ? 2 : 1;
    if (compact) {
      setChapter(targetChapter);
    } else {
      handleOpenDetail(targetChapter, triggerEl);
    }
  };

  const selectedIndex =
    selectedPhotoId !== null
      ? photos.findIndex((p) => p.id === selectedPhotoId)
      : -1;
  const selectedPhoto = selectedIndex >= 0 ? photos[selectedIndex] : null;
  const activeDialog = getChapterDialog(liveBundle, chapter || 1, guestName);
  const activeDockMeta = DOCK_ITEMS.find((d) => d.chapter === openDetail);

  const activeSceneMode: "map" | "venue" = chapter > 0 ? sceneMode : "venue";
  const mapDestination: QuestMapDestination =
    chapter === 5 ? "wishes" : chapter === 6 ? "gift" : "pendopo";

  const visibleRsvps = localRsvps.filter((r) => !r.is_hidden);
  const wishRsvps = visibleRsvps.filter((r) => r.message.trim().length > 0);
  const activeWish =
    wishRsvps.length > 0 ? wishRsvps[wishIndex % wishRsvps.length] : null;
  const primaryEvent = bundle.events[0] || null;
  const attireKey = inv.attire_style === "modern" ? "modern" : "adat";
  const brideSpriteUrl =
    inv.bride_photo_url || getAssetMeta(`bride_${attireKey}_walk_down`).png;
  const groomSpriteUrl =
    inv.groom_photo_url || getAssetMeta(`groom_${attireKey}_walk_down`).png;

  const speakerPortraitUrl = (() => {
    if (activeZone) {
      if (activeZone.id === "pendopo") return getAssetMeta("crew_coordinator_hijab").png;
      if (activeZone.id === "couple") return brideSpriteUrl;
      if (activeZone.id === "wishes") return getAssetMeta("guest_man_batik").png;
      return getAssetMeta("gift_chest_open").png;
    }
    switch (chapter) {
      case 1:
        return brideSpriteUrl;
      case 2:
        return getAssetMeta("crew_coordinator_hijab").png;
      case 3:
        return groomSpriteUrl;
      case 4:
        return getAssetMeta("crew_photographer").png;
      case 5:
        return getAssetMeta("guest_man_batik").png;
      case 6:
        return getAssetMeta("gift_chest_open").png;
      default:
        return getAssetMeta("crew_emcee").png;
    }
  })();

  const renderMatrimonyHud = () => (
    <div className="rpg-matrimony-hud" aria-label="Status Petualangan Pernikahan">
      <div className="rpg-hud-portrait">
        <img src={brideSpriteUrl} alt={brideDisplay} />
      </div>
      <div className="rpg-matrimony-center">
        <div className="rpg-matrimony-title">
          {brideDisplay} &amp; {groomDisplay} 🌸 ({formatIndonesianDate(inv.wedding_date)})
        </div>
        <div className="rpg-love-meter" aria-hidden="true">
          <div className="rpg-love-track">
            <span className="rpg-love-fill rpg-love-pink" />
          </div>
          <img
            src={getAssetMeta("emote_heart").png}
            alt=""
            className="rpg-love-heart"
          />
          <div className="rpg-love-track">
            <span className="rpg-love-fill rpg-love-green" />
          </div>
        </div>
        <div className="rpg-level-ribbon">
          LEVEL: MATRIMONY{activeZone ? ` • ${activeZone.label}` : ""}
        </div>
      </div>
      <div className="rpg-hud-portrait">
        <img src={groomSpriteUrl} alt={groomDisplay} />
      </div>
    </div>
  );

  useEffect(() => {
    setWishIndex(0);
  }, [wishRsvps.length]);

  useEffect(() => {
    if (activeSceneMode !== "map" || wishRsvps.length <= 1) return;
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)")?.matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setWishIndex((prev) => (prev + 1) % wishRsvps.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [activeSceneMode, wishRsvps.length]);

  useEffect(() => {
    if (chapter <= 0 || activeSceneMode !== "map" || isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "arrowup" || key === "w") {
        if (e.key.startsWith("Arrow")) e.preventDefault();
        handleDpadStep(0, -1);
      } else if (key === "arrowdown" || key === "s") {
        if (e.key.startsWith("Arrow")) e.preventDefault();
        handleDpadStep(0, 1);
      } else if (key === "arrowleft" || key === "a") {
        if (e.key.startsWith("Arrow")) e.preventDefault();
        handleDpadStep(-1, 0);
      } else if (key === "arrowright" || key === "d") {
        if (e.key.startsWith("Arrow")) e.preventDefault();
        handleDpadStep(1, 0);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [chapter, activeSceneMode, isModalOpen]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(holdTimerRef.current);
      }
    };
  }, []);

  const renderQuestMapOverlay = () => {
    if (activeSceneMode !== "map") return null;
    const rawMsg = activeWish ? activeWish.message.trim() : "";
    const wishSnippet =
      rawMsg.length > 56 ? `${rawMsg.slice(0, 56).trimEnd()}…` : rawMsg;

    const dpadDirs = [
      { key: "up", cls: "rpg-dpad-up", label: "Jalan Atas", arrow: "▲", dx: 0, dy: -1 },
      { key: "left", cls: "rpg-dpad-left", label: "Jalan Kiri", arrow: "◄", dx: -1, dy: 0 },
      { key: "right", cls: "rpg-dpad-right", label: "Jalan Kanan", arrow: "►", dx: 1, dy: 0 },
      { key: "down", cls: "rpg-dpad-down", label: "Jalan Bawah", arrow: "▼", dx: 0, dy: 1 },
    ] as const;

    return (
      <div className="rpg-quest-map-layer" data-destination={mapDestination}>
        <div className="rpg-quest-map-frame">
          <div className="rpg-quest-map-banner" aria-hidden="true">
            Quest Map
          </div>

          {primaryEvent && (
            <button
              type="button"
              className={`rpg-map-pin rpg-map-pin-primary rpg-map-pin-pendopo ${
                mapDestination === "pendopo" ? "active" : ""
              }`}
              style={{
                left: `${(QUEST_MAP_PINS.pendopo[0] / QUEST_MAP_LOGICAL_W) * 100}%`,
                top: `${(QUEST_MAP_PINS.pendopo[1] / QUEST_MAP_LOGICAL_H) * 100}%`,
              }}
              onClick={(e) => handlePinSelect(2, e.currentTarget)}
            >
              <span className="rpg-map-pin-title">{primaryEvent.title}</span>
              {primaryEvent.venue_name && (
                <span className="rpg-map-pin-sub">{primaryEvent.venue_name}</span>
              )}
            </button>
          )}

          {activeWish && (
            <div
              className="rpg-map-wish-bubble"
              style={{
                left: `${((QUEST_MAP_PINS.wishes[0] + 30) / QUEST_MAP_LOGICAL_W) * 100}%`,
                top: `${((QUEST_MAP_PINS.wishes[1] - 30) / QUEST_MAP_LOGICAL_H) * 100}%`,
              }}
            >
              <p className="rpg-map-wish-quote">“{wishSnippet}”</p>
              <span className="rpg-map-wish-author">
                — {activeWish.guest_name}
              </span>
            </div>
          )}

          <button
            type="button"
            className={`rpg-map-pin rpg-map-pin-wishes ${
              mapDestination === "wishes" ? "active" : ""
            }`}
            style={{
              left: `${(QUEST_MAP_PINS.wishes[0] / QUEST_MAP_LOGICAL_W) * 100}%`,
              top: `${(QUEST_MAP_PINS.wishes[1] / QUEST_MAP_LOGICAL_H) * 100}%`,
            }}
            onClick={(e) => handlePinSelect(5, e.currentTarget)}
          >
            <span className="rpg-map-pin-title">Buku Tamu &amp; Doa</span>
            {visibleRsvps.length > 0 && (
              <span className="rpg-map-pin-badge">
                {visibleRsvps.length} ucapan
              </span>
            )}
          </button>

          {bundle.gift_accounts.length > 0 && (
            <button
              type="button"
              className={`rpg-map-pin rpg-map-pin-gift ${
                mapDestination === "gift" ? "active" : ""
              }`}
              style={{
                left: `${(QUEST_MAP_PINS.gift[0] / QUEST_MAP_LOGICAL_W) * 100}%`,
                top: `${(QUEST_MAP_PINS.gift[1] / QUEST_MAP_LOGICAL_H) * 100}%`,
              }}
              onClick={(e) => handlePinSelect(6, e.currentTarget)}
            >
              <span className="rpg-map-pin-title">Amplop &amp; Kado</span>
            </button>
          )}
        </div>

        <div className="rpg-controls-hud">
          <div
            className="rpg-dpad"
            role="group"
            aria-label="Kontrol Arah Karakter"
          >
            {dpadDirs.map((dir) => (
              <button
                key={dir.key}
                type="button"
                className={`rpg-dpad-btn ${dir.cls}`}
                aria-label={dir.label}
                onPointerDown={() => startHoldDpad(dir.dx, dir.dy)}
                onPointerUp={stopHoldDpad}
                onPointerCancel={stopHoldDpad}
                onPointerLeave={stopHoldDpad}
                onClick={() => {
                  if (!heldDpadRef.current) {
                    handleDpadStep(dir.dx, dir.dy);
                  }
                  heldDpadRef.current = false;
                }}
              >
                {dir.arrow}
              </button>
            ))}
            <span className="rpg-dpad-center" aria-hidden="true" />
          </div>

          <div className="rpg-ab-pad">
            <button
              type="button"
              className="rpg-ab-btn rpg-btn-b"
              aria-label="Tombol Menu B"
              onClick={(e) => handleActionB(e.currentTarget)}
            >
              <span className="rpg-ab-circle">B</span>
              <span className="rpg-ab-caption">MENU</span>
            </button>
            <button
              type="button"
              className="rpg-ab-btn rpg-btn-a"
              aria-label="Tombol Aksi A"
              onClick={(e) => handleActionA(e.currentTarget)}
            >
              <span className="rpg-ab-circle">A</span>
              <span className="rpg-ab-caption">ACTION</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderDetailContent = (detailChapter: number) => {
    if (detailChapter === 1) {
      const brideFullDisplay = inv.bride_name.trim() || brideDisplay;
      const groomFullDisplay = inv.groom_name.trim() || groomDisplay;
      return (
        <section className="rpg-chapter-card">
          {compact && <div className="rpg-chapter-tag">BABAK I • MEMPELAI</div>}
          {inv.opening_quote.trim().length > 0 && (
            <p className="rpg-quote">“{inv.opening_quote}”</p>
          )}
          <div className="rpg-couple-cards">
            <div className="rpg-person-card">
              <img
                src={
                  inv.bride_photo_url ||
                  getAssetMeta(`bride_${inv.attire_style}_walk_down`).png
                }
                alt={brideFullDisplay}
                className="rpg-person-sprite"
              />
              <h3>{brideFullDisplay}</h3>
              <p>{inv.bride_parents}</p>
              {inv.bride_instagram && (
                <span className="rpg-ig-badge">{inv.bride_instagram}</span>
              )}
            </div>
            <div className="rpg-person-card">
              <img
                src={
                  inv.groom_photo_url ||
                  getAssetMeta(`groom_${inv.attire_style}_walk_down`).png
                }
                alt={groomFullDisplay}
                className="rpg-person-sprite"
              />
              <h3>{groomFullDisplay}</h3>
              <p>{inv.groom_parents}</p>
              {inv.groom_instagram && (
                <span className="rpg-ig-badge">{inv.groom_instagram}</span>
              )}
            </div>
          </div>
        </section>
      );
    }

    if (detailChapter === 2) {
      return (
        <section className="rpg-chapter-card">
          {compact && (
            <>
              <div className="rpg-chapter-tag">BABAK II • JADWAL ACARA &amp; LOKASI</div>
              <h3 className="rpg-sheet-heading">Rangkaian Acara</h3>
            </>
          )}
          <div className="rpg-events-list">
            {bundle.events.map((ev) => (
              <div key={ev.id} className="rpg-event-box">
                <div className="rpg-event-title">{ev.title}</div>
                <div className="rpg-event-time">
                  {formatIndonesianDate(ev.event_date)} • {ev.start_time}
                  {ev.end_time ? ` – ${ev.end_time}` : ""}
                </div>
                <div className="rpg-event-venue">{ev.venue_name}</div>
                <div className="rpg-event-addr">{ev.address}</div>
                <div className="rpg-event-actions">
                  <a
                    href={sanitizeSafeUrl(ev.map_url) || "https://maps.google.com"}
                    target="_blank"
                    rel="noreferrer"
                    className="rpg-action-btn"
                  >
                    Buka Google Maps
                  </a>
                </div>
              </div>
            ))}
          </div>

          <div className="rpg-meta-badges">
            {inv.dress_code && (
              <div className="rpg-info-chip">
                <img
                  src={getAssetMeta("icon_dress_code").png}
                  alt=""
                  className="pixel-icon-sm"
                />
                <span>
                  <strong>Dress Code:</strong> {inv.dress_code}
                </span>
              </div>
            )}
            {inv.wheelchair_accessible === 1 && (
              <div className="rpg-info-chip">
                <img
                  src={getAssetMeta("icon_accessibility").png}
                  alt=""
                  className="pixel-icon-sm"
                />
                <span>Ramah Kursi Roda &amp; Lansia</span>
              </div>
            )}
            {inv.shuttle_info && (
              <div className="rpg-info-chip">
                <img
                  src={getAssetMeta("icon_shuttle").png}
                  alt=""
                  className="pixel-icon-sm"
                />
                <span>{inv.shuttle_info}</span>
              </div>
            )}
            {sanitizeSafeUrl(inv.livestream_url) && (
              <div className="rpg-info-chip">
                <img
                  src={getAssetMeta("icon_livestream").png}
                  alt=""
                  className="pixel-icon-sm"
                />
                <a
                  href={sanitizeSafeUrl(inv.livestream_url)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Tonton Siaran Langsung (Livestream)
                </a>
              </div>
            )}
          </div>
        </section>
      );
    }

    if (detailChapter === 3) {
      return (
        <section className="rpg-chapter-card">
          {compact && (
            <>
              <div className="rpg-chapter-tag">BABAK III • PERJALANAN CINTA</div>
              <h3 className="rpg-sheet-heading">Kisah Kami</h3>
            </>
          )}
          <div className="rpg-story-timeline">
            {bundle.love_stories.map((st) => (
              <div key={st.id} className="rpg-story-item">
                <div className="rpg-story-period">{st.period}</div>
                <div className="rpg-story-title">{st.title}</div>
                <p className="rpg-story-text">{st.story}</p>
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (detailChapter === 4) {
      return (
        <section className="rpg-chapter-card">
          {compact && (
            <>
              <div className="rpg-chapter-tag">BABAK IV • GALERI MOMEN</div>
              <h3 className="rpg-sheet-heading">Galeri Foto</h3>
            </>
          )}
          {photos.length === 0 ? (
            <p className="rpg-empty-note">Belum ada foto yang dibagikan pada album ini.</p>
          ) : (
            <div className="rpg-gallery-grid">
              {photos.map((ph, idx) => {
                const label = ph.caption || `Foto ${idx + 1} dari ${photos.length}`;
                return (
                  <button
                    key={ph.id}
                    ref={(el) => {
                      thumbRefs.current.set(ph.id, el);
                    }}
                    type="button"
                    className="rpg-gallery-thumb"
                    onClick={(e) => handleOpenPhoto(ph.id, e.currentTarget)}
                    aria-label={`Buka ${label}`}
                  >
                    <img src={ph.url} alt={label} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      );
    }

    if (detailChapter === 5) {
      return (
        <section className="rpg-chapter-card">
          {compact && (
            <>
              <div className="rpg-chapter-tag">BABAK V • BUKU TAMU &amp; RSVP</div>
              <h3 className="rpg-sheet-heading">Konfirmasi Kehadiran &amp; Doa</h3>
            </>
          )}
          <form onSubmit={handleRsvpSubmit} className="rpg-rsvp-form">
            <div className="rpg-field-row">
              <input
                type="text"
                value={rsvpName}
                onChange={(e) => setRsvpName(e.target.value)}
                placeholder="Nama Anda"
                required
                className="rpg-input"
              />
              <select
                value={attendance}
                onChange={(e) =>
                  setAttendance(e.target.value as "hadir" | "tidak_hadir" | "ragu")
                }
                className="rpg-input"
                aria-label="Status Kehadiran"
              >
                <option value="hadir">✔ Hadir</option>
                <option value="tidak_hadir">✖ Berhalangan</option>
                <option value="ragu">? Masih Ragu</option>
              </select>
              <input
                type="number"
                min={1}
                max={10}
                value={pax}
                onChange={(e) => setPax(Number(e.target.value) || 1)}
                className="rpg-input rpg-input-pax"
                aria-label="Jumlah Tamu"
              />
            </div>

            <div className="rpg-avatar-picker">
              <span className="rpg-picker-label">Pilih Karakter Tamu di Peta:</span>
              <div className="rpg-avatar-list">
                {GUEST_AVATAR_OPTIONS.map((av) => (
                  <button
                    key={av.key}
                    type="button"
                    aria-pressed={avatarKey === av.key}
                    className={`rpg-avatar-chip ${avatarKey === av.key ? "selected" : ""}`}
                    onClick={() => setAvatarKey(av.key)}
                  >
                    <img src={getAssetMeta(av.key).png} alt={av.label} />
                    <span>{av.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tulis ucapan & doa restu untuk kedua mempelai..."
              className="rpg-input"
            />
            <button type="submit" disabled={submitting} className="rpg-action-btn">
              {submitting ? "Mengirim..." : "📨 Kirim RSVP & Munculkan Karakter"}
            </button>
            {rsvpSuccess && (
              <div className="rpg-rsvp-status ok" role="status">
                {rsvpSuccess}
              </div>
            )}
            {rsvpError && (
              <div className="rpg-rsvp-status err" role="alert">
                {rsvpError}
              </div>
            )}
          </form>

          <div className="rpg-wishes-feed">
            {localRsvps.map((r) => (
              <div key={r.id} className="rpg-wish-card">
                <img
                  src={getAssetMeta(r.avatar_key || "guest_man_batik").png}
                  alt=""
                  className="rpg-wish-avatar"
                />
                <div>
                  <div className="rpg-wish-header">
                    <strong>{r.guest_name}</strong>
                    <span className={`rpg-att-badge att-${r.attendance}`}>
                      {r.attendance === "hadir"
                        ? `Hadir (${r.pax})`
                        : r.attendance === "tidak_hadir"
                        ? "Berhalangan"
                        : "Ragu"}
                    </span>
                  </div>
                  <p>{r.message}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    return (
      <section className="rpg-chapter-card">
        {compact && (
          <>
            <div className="rpg-chapter-tag">BABAK VI • AMPLOP DIGITAL &amp; KADO</div>
            <h3 className="rpg-sheet-heading">Tanda Kasih Pernikahan</h3>
          </>
        )}
        <div className="rpg-gift-list">
          {bundle.gift_accounts.map((g) => (
            <div key={g.id} className="rpg-gift-card">
              <div>
                <div className="rpg-gift-bank">{g.bank_name}</div>
                <div className="rpg-gift-num">{g.account_number}</div>
                <div className="rpg-gift-holder">a.n. {g.account_holder}</div>
              </div>
              <button
                type="button"
                className="rpg-action-btn"
                onClick={() => handleCopyAccount(g.account_number)}
              >
                {copiedAccount === g.account_number
                  ? copyStatus === "error"
                    ? `⚠ Salin manual: ${g.account_number}`
                    : "✔ Tersalin!"
                  : "📋 Salin Rekening"}
              </button>
            </div>
          ))}
        </div>
        {bundle.gift_accounts[0]?.shipping_address && (
          <div className="rpg-shipping-box">
            📦 <strong>Alamat Kirim Kado Fisik:</strong>{" "}
            {bundle.gift_accounts[0].shipping_address}
          </div>
        )}
      </section>
    );
  };

  const renderPhotoDialogBody = () => {
    if (!selectedPhoto) return null;
    const total = photos.length;
    const posText = `${selectedIndex + 1} dari ${total}`;
    const captionText = selectedPhoto.caption || `Foto ${posText}`;
    const isBroken = Boolean(brokenPhotoIds[selectedPhoto.id]);

    return (
      <div className="rpg-lightbox-view">
        <div className="rpg-dialog-header">
          <div className="rpg-dialog-heading-group">
            <span className="rpg-lightbox-counter">{posText}</span>
            <h2 id="rpg-dialog-title" className="rpg-dialog-title">
              {captionText}
            </h2>
          </div>
          <button
            type="button"
            className="rpg-dialog-close-btn"
            onClick={handleCloseModal}
          >
            Tutup
          </button>
        </div>

        <div className="rpg-lightbox-frame">
          {isBroken ? (
            <div className="rpg-lightbox-broken" role="status">
              Foto tidak dapat dimuat ({captionText}).
            </div>
          ) : (
            <img
              src={selectedPhoto.url}
              alt={captionText}
              className="rpg-lightbox-img"
              onError={() =>
                setBrokenPhotoIds((prev) => ({
                  ...prev,
                  [selectedPhoto.id]: true,
                }))
              }
            />
          )}
        </div>

        <div className="rpg-lightbox-controls">
          {total > 1 && (
            <div className="rpg-lightbox-nav">
              <button
                type="button"
                className="rpg-action-btn"
                disabled={selectedIndex <= 0}
                onClick={() => setSelectedPhotoId(photos[selectedIndex - 1].id)}
              >
                ◀ Sebelumnya
              </button>
              <button
                type="button"
                className="rpg-action-btn"
                disabled={selectedIndex >= total - 1}
                onClick={() => setSelectedPhotoId(photos[selectedIndex + 1].id)}
              >
                Berikutnya ▶
              </button>
            </div>
          )}
          <button
            type="button"
            className="rpg-secondary-btn"
            onClick={handleBackToGallery}
          >
            Kembali ke galeri
          </button>
        </div>
      </div>
    );
  };

  const renderModal = () => (
    <dialog
      ref={dialogRef}
      className={`rpg-detail-dialog ${selectedPhoto ? "rpg-detail-dialog-photo" : ""}`}
      aria-labelledby="rpg-dialog-title"
      onCancel={handleDialogCancel}
      onClick={handleDialogBackdropClick}
    >
      <div className="rpg-dialog-surface">
        {selectedPhoto ? (
          renderPhotoDialogBody()
        ) : openDetail !== null ? (
          <>
            <div className="rpg-dialog-header">
              <h2 id="rpg-dialog-title" className="rpg-dialog-title">
                {activeDockMeta?.title || "Detail Undangan"}
              </h2>
              <button
                type="button"
                className="rpg-dialog-close-btn"
                onClick={handleCloseModal}
              >
                Tutup
              </button>
            </div>
            <div className="rpg-dialog-body">{renderDetailContent(openDetail)}</div>
          </>
        ) : null}
      </div>
    </dialog>
  );

  if (compact) {
    return (
      <div
        className="rpg-player-shell rpg-player-compact"
        data-venue={inv.venue_bg}
        data-attire={inv.attire_style}
        data-pet={inv.companion_pet}
      >
        <div className="rpg-stage-pane">
          <div className="rpg-hud-top">
            <div className="rpg-hud-couple">
              <img
                src={getAssetMeta("icon_rings").png}
                alt=""
                className="pixel-icon-sm"
              />
              <span>
                {brideDisplay} &amp; {groomDisplay}
              </span>
            </div>
            <div className="rpg-hud-guest">👤 {guestName}</div>
            <button
              type="button"
              className="rpg-hud-audio-btn"
              onClick={handleToggleMusic}
            >
              <img
                src={getAssetMeta("icon_music").png}
                alt=""
                className="pixel-icon-sm"
              />
              <span>{bgmOn ? "BGM ON" : "BGM OFF"}</span>
            </button>
          </div>
          {chapter > 0 && renderMatrimonyHud()}

          <div
            className="rpg-stage-viewport"
            data-scene={activeSceneMode}
          >
            <RpgDioramaCanvas
              bundle={liveBundle}
              chapter={chapter}
              isChestOpen={isChestOpen}
              guestName={guestName}
              mode="compact"
              sceneMode={activeSceneMode}
              mapDestination={mapDestination}
              manualPos={manualPos}
              dpadVector={dpadVector}
              onManualPosChange={handleCanvasManualPosChange}
              onProximityZoneChange={setActiveZone}
            />

            {chapter === 0 && (
              <div className="rpg-cover-overlay rpg-cover-compact">
                <div className="rpg-cover-center">
                  <p className="rpg-cover-sub">Undangan pernikahan</p>
                  <h2 className="rpg-cover-title">
                    {brideDisplay} &amp; {groomDisplay}
                  </h2>
                  <p className="rpg-cover-date">
                    {formatIndonesianDate(inv.wedding_date)}
                  </p>
                </div>

                <p className="rpg-cover-recipient">
                  Kepada <span className="rpg-cover-recipient-name">{guestName}</span>
                </p>

                <button
                  type="button"
                  className="rpg-start-btn"
                  onClick={handleOpenInvitation}
                >
                  Buka undangan
                </button>
              </div>
            )}

            {chapter > 0 && (
              <>
                <button
                  type="button"
                  className="rpg-stage-scene-btn"
                  onClick={handleToggleSceneMode}
                >
                  <img
                    src={getAssetMeta("icon_map").png}
                    alt=""
                    className="pixel-icon-sm"
                  />
                  <span>
                    {sceneMode === "map" ? "🏛 Pelaminan" : "🗺 Peta Quest"}
                  </span>
                </button>
                <button
                  type="button"
                  className="rpg-stage-next-btn"
                  onClick={nextChapter}
                >
                  Lanjut Babak ▸
                </button>
                {renderQuestMapOverlay()}
              </>
            )}
          </div>
        </div>

        <div className="rpg-content-pane">
          <nav className="rpg-icon-dock" aria-label="Navigasi Babak Undangan">
            {visibleDockItems.map((item) => (
              <button
                key={item.chapter}
                type="button"
                className={`rpg-dock-btn ${chapter === item.chapter ? "active" : ""}`}
                onClick={() => setChapter(item.chapter)}
              >
                <img
                  src={getAssetMeta(item.icon).png}
                  alt=""
                  className="pixel-icon-dock"
                />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="rpg-bottom-sheet">
            {renderDetailContent(
              chapter > 0 && visibleDockItems.some((d) => d.chapter === chapter) ? chapter : 1
            )}
          </div>
        </div>

        {renderModal()}
      </div>
    );
  }

  return (
    <div
      className="rpg-public-stage-shell"
      data-venue={inv.venue_bg}
      data-attire={inv.attire_style}
      data-pet={inv.companion_pet}
      data-scene={activeSceneMode}
    >
      <div className="rpg-public-canvas-layer">
        <RpgDioramaCanvas
          bundle={liveBundle}
          chapter={chapter}
          isChestOpen={isChestOpen}
          guestName={guestName}
          mode="public"
          sceneMode={activeSceneMode}
          mapDestination={mapDestination}
          manualPos={manualPos}
          dpadVector={dpadVector}
          onManualPosChange={handleCanvasManualPosChange}
          onProximityZoneChange={setActiveZone}
        />
      </div>

      {/* COVER OVERLAY */}
      {chapter === 0 && (
        <div className="rpg-cover-public">
          <div className="rpg-cover-spacer" aria-hidden="true" />
          <div className="rpg-cover-card">
            <p className="rpg-cover-sub">Undangan pernikahan</p>
            <h1 className="rpg-cover-title">
              {brideDisplay} &amp; {groomDisplay}
            </h1>
            <p className="rpg-cover-date">
              {formatIndonesianDate(inv.wedding_date)}
            </p>
            <p className="rpg-cover-recipient">
              Kepada <span className="rpg-cover-recipient-name">{guestName}</span>
            </p>

            <button
              type="button"
              className="rpg-start-btn"
              onClick={handleOpenInvitation}
            >
              Buka undangan
            </button>
          </div>
        </div>
      )}

      {/* TOP HUD */}
      {chapter > 0 && (
        <header className="rpg-public-hud">
          <div className="rpg-public-hud-bar">
            <div className="rpg-hud-couple">
              <img
                src={getAssetMeta("icon_rings").png}
                alt=""
                className="pixel-icon-sm"
              />
              <span>
                {brideDisplay} &amp; {groomDisplay}
              </span>
            </div>
            <div className="rpg-public-hud-right">
              <span className="rpg-hud-guest">👤 {guestName}</span>
              <button
                type="button"
                className="rpg-hud-scene-btn"
                onClick={handleToggleSceneMode}
              >
                <img
                  src={getAssetMeta("icon_map").png}
                  alt=""
                  className="pixel-icon-sm"
                />
                <span>
                  {sceneMode === "map" ? "🏛 Pelaminan" : "🗺 Peta Quest"}
                </span>
              </button>
              <button
                type="button"
                className="rpg-hud-audio-btn"
                onClick={handleToggleMusic}
                aria-pressed={bgmOn}
              >
                <img
                  src={getAssetMeta("icon_music").png}
                  alt=""
                  className="pixel-icon-sm"
                />
                <span>{bgmOn ? "Musik ON" : "Musik OFF"}</span>
              </button>
            </div>
          </div>
          {renderMatrimonyHud()}
        </header>
      )}

      {/* QUEST MAP INTERACTIVE OVERLAY */}
      {chapter > 0 && renderQuestMapOverlay()}

      {/* SIDE MENUS (LEFT: Mempelai/Acara/Kisah | RIGHT: Galeri/RSVP/Amplop) */}
      {chapter > 0 && (
        <nav className="rpg-side-nav" aria-label="Menu Detail Undangan">
          {visibleDockItems.map((item) => {
            const isActive = openDetail === item.chapter || chapter === item.chapter;
            return (
              <button
                key={item.chapter}
                type="button"
                className={`rpg-side-box ${isActive ? "active" : ""}`}
                aria-expanded={openDetail === item.chapter}
                onClick={(e) => handleOpenDetail(item.chapter, e.currentTarget)}
              >
                <img
                  src={getAssetMeta(item.icon).png}
                  alt=""
                  className="pixel-icon-dock"
                />
                <span className="rpg-side-box-label">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* BOTTOM NARRATOR OVERLAY */}
      {chapter > 0 && (
        <div className="rpg-public-narrator">
          <div className="rpg-narrator-box">
            <div className="rpg-narrator-portrait">
              <img src={speakerPortraitUrl} alt={activeDialog.speaker} />
            </div>
            <div className="rpg-narrator-copy">
              <span className="rpg-narrator-speaker">
                {activeZone ? activeZone.label : activeDialog.speaker}
              </span>
              <p className="rpg-narrator-text">
                {activeZone
                  ? `Dekat ${activeZone.label.replace("AREA: ", "")} — tekan 'A' untuk ${activeZone.actionLabel.toLowerCase()}!`
                  : activeDialog.text}
              </p>
              <div className="rpg-narrator-choices">
                <button
                  type="button"
                  className="rpg-choice-btn rpg-choice-a"
                  onClick={(e) =>
                    handleOpenDetail(activeZone ? activeZone.chapter : 5, e.currentTarget)
                  }
                >
                  {activeZone ? `Ⓐ ${activeZone.actionLabel}` : "Ⓐ Konfirmasi Hadir (RSVP)"}
                </button>
                <button
                  type="button"
                  className="rpg-choice-btn rpg-choice-b"
                  onClick={(e) =>
                    handleOpenDetail(bundle.events.length > 0 ? 2 : 1, e.currentTarget)
                  }
                >
                  {bundle.events.length > 0 ? "Ⓑ Lihat Denah & Acara" : "Ⓑ Profil Mempelai"}
                </button>
              </div>
            </div>
            <button
              type="button"
              className="rpg-narrator-next-btn"
              onClick={nextChapter}
            >
              Lanjut babak ▸
            </button>
          </div>
        </div>
      )}

      {renderModal()}
    </div>
  );
};
