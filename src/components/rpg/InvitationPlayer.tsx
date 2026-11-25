import React, { useEffect, useState } from "react";
import { RpgDioramaCanvas } from "./RpgDioramaCanvas";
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

const DOCK_ITEMS = [
  { chapter: 1, label: "Mempelai", icon: "icon_rings" },
  { chapter: 2, label: "Acara", icon: "icon_calendar" },
  { chapter: 3, label: "Kisah", icon: "icon_story" },
  { chapter: 4, label: "Galeri", icon: "icon_camera" },
  { chapter: 5, label: "RSVP", icon: "icon_rsvp" },
  { chapter: 6, label: "Amplop", icon: "icon_gift" },
] as const;

export const InvitationPlayer: React.FC<InvitationPlayerProps> = ({
  bundle,
  guestName = "Tamu Kehormatan",
  onSubmitRsvp,
  compact = false,
}) => {
  const [chapter, setChapter] = useState<number>(0);
  const [isChestOpen, setIsChestOpen] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState<string | null>(null);
  const [bgmOn, setBgmOn] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // RSVP form state
  const [rsvpName, setRsvpName] = useState(guestName);
  const [attendance, setAttendance] = useState<"hadir" | "tidak_hadir" | "ragu">("hadir");
  const [pax, setPax] = useState(2);
  const [avatarKey, setAvatarKey] = useState<GuestAvatarKey>("guest_man_batik");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [rsvpError, setRsvpError] = useState<string | null>(null);
  const [localRsvps, setLocalRsvps] = useState<RsvpItem[]>(bundle.rsvps || []);

  useEffect(() => {
    setLocalRsvps(bundle.rsvps || []);
  }, [bundle.rsvps]);

  useEffect(() => {
    setRsvpName(guestName);
  }, [guestName]);

  useEffect(() => {
    return () => {
      sharedMusicBox.stop();
    };
  }, []);

  const inv = bundle.invitation;

  const handleOpenInvitation = () => {
    setChapter(1);
    sharedMusicBox.start(inv.music_theme, inv.music_url);
    setBgmOn(true);
  };

  const handleToggleMusic = () => {
    const playing = sharedMusicBox.toggle(inv.music_theme, inv.music_url);
    setBgmOn(playing);
  };

  const handleCopyAccount = (accNumber: string) => {
    setIsChestOpen(true);
    setCopiedAccount(accNumber);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(accNumber).catch(() => {});
    }
  };

  const handleRsvpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rsvpName.trim()) return;
    setSubmitting(true);
    setRsvpError(null);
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
    } catch (err) {
      setRsvpError(err instanceof Error ? err.message : "Gagal mengirim RSVP.");
    } finally {
      setSubmitting(false);
    }
  };

  const nextChapter = () => {
    setChapter((prev) => (prev >= 6 ? 1 : prev + 1));
  };

  const liveBundle: InvitationBundle = {
    ...bundle,
    rsvps: localRsvps,
  };

  return (
    <div
      className={`rpg-player-shell ${compact ? "rpg-player-compact" : ""}`}
      data-venue={inv.venue_bg}
      data-attire={inv.attire_style}
      data-pet={inv.companion_pet}
    >
      <div className="rpg-stage-pane">
        {/* TOP HUD */}
        <div className="rpg-hud-top">
        <div className="rpg-hud-couple">
          <img
            src={getAssetMeta("icon_rings").png}
            alt=""
            className="pixel-icon-sm"
          />
          <span>
            {inv.groom_nickname} &amp; {inv.bride_nickname}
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

      {/* 2.5D HD PIXEL DIORAMA VIEWPORT */}
      <div className="rpg-stage-viewport">
        <RpgDioramaCanvas
          bundle={liveBundle}
          chapter={chapter}
          isChestOpen={isChestOpen}
          guestName={guestName}
        />

        {/* CHAPTER 0: COVER OVERLAY ("BUKA UNDANGAN") */}
        {chapter === 0 && (
          <div className="rpg-cover-overlay">
            <div className="rpg-quest-pill">★ WEDDING INVITATION QUEST ★</div>
            <div className="rpg-cover-center">
              <p className="rpg-cover-sub">The Wedding Of</p>
              {compact ? (
                <h2 className="rpg-cover-title">
                  {inv.groom_nickname} &amp; {inv.bride_nickname}
                </h2>
              ) : (
                <h1 className="rpg-cover-title">
                  {inv.groom_nickname} &amp; {inv.bride_nickname}
                </h1>
              )}
              <p className="rpg-cover-date">{inv.wedding_date}</p>
            </div>

            <div className="rpg-guest-pass">
              <img
                src={getAssetMeta("icon_envelope").png}
                alt=""
                className="pixel-icon-md"
              />
              <div>
                <div className="rpg-pass-label">Kepada Yth. Bapak/Ibu/Saudara/i:</div>
                <div className="rpg-pass-name">{guestName}</div>
              </div>
            </div>

            <button
              type="button"
              className="rpg-start-btn"
              onClick={handleOpenInvitation}
            >
              ▶ BUKA UNDANGAN
            </button>
          </div>
        )}

        {/* FLOATING NEXT CHAPTER BUTTON ON STAGE */}
        {chapter > 0 && (
          <button
            type="button"
            className="rpg-stage-next-btn"
            onClick={nextChapter}
          >
            Lanjut Babak ▸
          </button>
        )}
      </div>
      </div>

      <div className="rpg-content-pane">
      {/* 6-ICON QUICK NAVIGATION DOCK */}
      <nav className="rpg-icon-dock" aria-label="Navigasi Babak Undangan">
        {DOCK_ITEMS.map((item) => (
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

      {/* SYNCHRONIZED BOTTOM DETAIL SHEET */}
      <div className="rpg-bottom-sheet">
        {(chapter === 0 || chapter === 1) && (
          <section className="rpg-chapter-card">
            <div className="rpg-chapter-tag">BABAK I • MEMPELAI</div>
            <p className="rpg-quote">“{inv.opening_quote}”</p>
            <div className="rpg-couple-cards">
              <div className="rpg-person-card">
                <img
                  src={
                    inv.groom_photo_url ||
                    getAssetMeta(`groom_${inv.attire_style}_walk_down`).png
                  }
                  alt={inv.groom_name}
                  className="rpg-person-sprite"
                />
                <h3>{inv.groom_name}</h3>
                <p>{inv.groom_parents}</p>
                {inv.groom_instagram && (
                  <span className="rpg-ig-badge">{inv.groom_instagram}</span>
                )}
              </div>
              <div className="rpg-person-card">
                <img
                  src={
                    inv.bride_photo_url ||
                    getAssetMeta(`bride_${inv.attire_style}_walk_down`).png
                  }
                  alt={inv.bride_name}
                  className="rpg-person-sprite"
                />
                <h3>{inv.bride_name}</h3>
                <p>{inv.bride_parents}</p>
                {inv.bride_instagram && (
                  <span className="rpg-ig-badge">{inv.bride_instagram}</span>
                )}
              </div>
            </div>
          </section>
        )}

        {chapter === 2 && (
          <section className="rpg-chapter-card">
            <div className="rpg-chapter-tag">BABAK II • JADWAL ACARA &amp; LOKASI</div>
            <h2 className="rpg-sheet-heading">Rangkaian Acara</h2>
            <div className="rpg-events-list">
              {bundle.events.map((ev) => (
                <div key={ev.id} className="rpg-event-box">
                  <div className="rpg-event-title">{ev.title}</div>
                  <div className="rpg-event-time">
                    📅 {ev.event_date} • ⏰ {ev.start_time}
                    {ev.end_time ? ` – ${ev.end_time}` : ""}
                  </div>
                  <div className="rpg-event-venue">📍 {ev.venue_name}</div>
                  <div className="rpg-event-addr">{ev.address}</div>
                  <div className="rpg-event-actions">
                    <a
                      href={sanitizeSafeUrl(ev.map_url) || "https://maps.google.com"}
                      target="_blank"
                      rel="noreferrer"
                      className="rpg-action-btn"
                    >
                      🗺️ Buka Google Maps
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
        )}

        {chapter === 3 && (
          <section className="rpg-chapter-card">
            <div className="rpg-chapter-tag">BABAK III • PERJALANAN CINTA</div>
            <h2 className="rpg-sheet-heading">Kisah Kami</h2>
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
        )}

        {chapter === 4 && (
          <section className="rpg-chapter-card">
            <div className="rpg-chapter-tag">BABAK IV • GALERI MOMEN</div>
            <h2 className="rpg-sheet-heading">Galeri Foto</h2>
            <div className="rpg-gallery-grid">
              {bundle.gallery_photos.map((ph) => (
                <button
                  key={ph.id}
                  type="button"
                  className="rpg-gallery-thumb"
                  onClick={() => setLightboxUrl(ph.url)}
                >
                  <img src={ph.url} alt={ph.caption} />
                  <span>{ph.caption}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {chapter === 5 && (
          <section className="rpg-chapter-card">
            <div className="rpg-chapter-tag">BABAK V • BUKU TAMU &amp; RSVP</div>
            <h2 className="rpg-sheet-heading">Konfirmasi Kehadiran &amp; Doa</h2>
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
                    setAttendance(
                      e.target.value as "hadir" | "tidak_hadir" | "ragu"
                    )
                  }
                  className="rpg-input"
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
                      className={`rpg-avatar-chip ${
                        avatarKey === av.key ? "selected" : ""
                      }`}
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
              <button
                type="submit"
                disabled={submitting}
                className="rpg-action-btn"
              >
                {submitting ? "Mengirim..." : "📨 Kirim RSVP & Munculkan Karakter"}
              </button>
              {rsvpError && (
                <div style={{ color: "#f87171", fontSize: "12px" }}>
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
        )}

        {chapter === 6 && (
          <section className="rpg-chapter-card">
            <div className="rpg-chapter-tag">BABAK VI • AMPLOP DIGITAL &amp; KADO</div>
            <h2 className="rpg-sheet-heading">Tanda Kasih Pernikahan</h2>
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
                      ? "✔ Tersalin!"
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
        )}
      </div>
      </div>

      {/* LIGHTBOX */}
      {lightboxUrl && (
        <div
          className="rpg-lightbox"
          onClick={() => setLightboxUrl(null)}
          role="dialog"
        >
          <img src={lightboxUrl} alt="Preview" />
        </div>
      )}
    </div>
  );
};
