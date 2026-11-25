import React, { useEffect, useState } from "react";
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
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [newGuestName, setNewGuestName] = useState("");

  const loadUserInvitation = async () => {
    try {
      const listRes = await fetch("/api/invitations");
      if (!listRes.ok) return;
      const listData = await listRes.json();
      const first = listData?.invitations?.[0];
      if (first?.id) {
        const detailRes = await fetch(`/api/invitations/${first.id}`);
        if (detailRes.ok) {
          const fullBundle = (await detailRes.json()) as InvitationBundle;
          setBundle(fullBundle);
        }
      }
    } catch {
      // ignore offline/demo errors
    }
  };

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d?.user) {
          setUser(d.user);
          loadUserInvitation();
        }
      })
      .catch(() => {});
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const endpoint =
      authMode === "register" ? "/api/auth/register" : "/api/auth/login";
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, name }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || "Gagal masuk.");
        return;
      }
      setUser(data.user);
      await loadUserInvitation();
    } catch {
      setAuthError("Gagal menghubungi server.");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setBundle(DEMO_BUNDLE);
    setSaveMessage(null);
  };

  const updateInv = (patch: Partial<InvitationBundle["invitation"]>) => {
    setBundle((prev) => ({
      ...prev,
      invitation: { ...prev.invitation, ...patch },
    }));
  };

  const handleSaveAndPublish = async () => {
    setSaveMessage("Menyimpan ke Turso DB...");
    try {
      const inv = bundle.invitation;
      const isDemo = inv.id === "inv-demo-raka-nadya";
      const res = await fetch(
        isDemo ? "/api/invitations" : `/api/invitations/${inv.id}`,
        {
          method: isDemo ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...inv,
            status: "published",
            events: bundle.events,
            love_stories: bundle.love_stories,
            gallery_photos: bundle.gallery_photos,
            gift_accounts: bundle.gift_accounts,
            guests: bundle.guests,
          }),
        }
      );
      if (res.ok) {
        const saved = (await res.json()) as InvitationBundle;
        setBundle(saved);
        setSaveMessage(
          `✔ Tersimpan & Dipublikasikan di Turso DB! Link publik: ${buildPublicInvitationUrl(
            saved.invitation.slug
          )}`
        );
      } else {
        const err = await res.json().catch(() => ({}));
        setSaveMessage(`⚠ ${err.error || "Login terlebih dahulu untuk menyimpan."}`);
      }
    } catch {
      setSaveMessage("⚠ Mode lokal: perubahan diterapkan di Live Preview.");
    }
  };

  const handleAddGuest = () => {
    if (!newGuestName.trim()) return;
    setBundle((prev) => ({
      ...prev,
      guests: [
        {
          id: `gst-${Date.now()}`,
          invitation_id: prev.invitation.id,
          name: newGuestName.trim(),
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
    setBundle((prev) => ({
      ...prev,
      guests: prev.guests.filter((g) => g.id !== guestId),
    }));
  };

  const handleDeleteRsvp = async (rsvpId: string) => {
    const invId = bundle.invitation.id;
    if (invId !== "inv-demo-raka-nadya") {
      await fetch(`/api/invitations/${invId}/rsvps/${rsvpId}`, {
        method: "DELETE",
      }).catch(() => {});
    }
    setBundle((prev) => ({
      ...prev,
      rsvps: prev.rsvps.filter((r) => r.id !== rsvpId),
    }));
  };

  const inv = bundle.invitation;

  return (
    <div className="site-container">
      <header className="site-navbar">
        <div
          className="site-brand"
          onClick={() => onNavigate("/")}
          style={{ cursor: "pointer" }}
        >
          <img
            src={getAssetMeta("icon_rings").png}
            alt=""
            className="pixel-icon-md"
          />
          <span>MOMENTLY STUDIO</span>
        </div>
        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          {user && (
            <>
              <span style={{ fontSize: "12.5px", color: "var(--gold)" }}>
                👤 {user.name} ({user.email})
              </span>
              <button
                type="button"
                className="preset-pill"
                onClick={handleLogout}
              >
                Keluar
              </button>
            </>
          )}
          <button
            type="button"
            className="preset-pill"
            onClick={() => onNavigate(`/u/${inv.slug}`)}
          >
            🔗 Buka Link Undangan (/u/{inv.slug})
          </button>
          <button
            type="button"
            className="preset-pill active"
            onClick={handleSaveAndPublish}
          >
            💾 Simpan &amp; Publish ke Turso DB
          </button>
        </div>
      </header>

      {saveMessage && (
        <div
          style={{
            background: "rgba(243, 201, 105, 0.15)",
            border: "1px solid var(--gold)",
            color: "var(--gold)",
            padding: "10px 16px",
            borderRadius: "10px",
            marginBottom: "18px",
            fontSize: "13px",
          }}
        >
          {saveMessage}
        </div>
      )}

      {!user && (
        <div className="builder-card" style={{ marginBottom: "22px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <div>
              <strong style={{ color: "var(--gold)" }}>
                Daftar / Masuk Akun Pengantin
              </strong>
              <p style={{ fontSize: "12.5px", color: "var(--text-muted)" }}>
                Kamu sudah bisa mengedit Live Preview di bawah, atau daftar akun
                agar undanganmu tersimpan permanen di Turso DB.
              </p>
            </div>
            <form
              onSubmit={handleAuth}
              style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
            >
              {authMode === "register" && (
                <input
                  type="text"
                  placeholder="Nama Panggilan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="form-input"
                  style={{ width: "140px" }}
                />
              )}
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="form-input"
                style={{ width: "180px" }}
              />
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="form-input"
                style={{ width: "140px" }}
              />
              <button type="submit" className="preset-pill active">
                {authMode === "register" ? "Daftar" : "Masuk"}
              </button>
              <button
                type="button"
                className="preset-pill"
                onClick={() =>
                  setAuthMode(authMode === "register" ? "login" : "register")
                }
              >
                {authMode === "register" ? "Sudah punya akun?" : "Buat akun"}
              </button>
            </form>
          </div>
          {authError && (
            <div style={{ color: "#f87171", fontSize: "12px", marginTop: "8px" }}>
              {authError}
            </div>
          )}
        </div>
      )}

      <div className="builder-grid">
        {/* LEFT: 4-STEP COUPLE BUILDER */}
        <div className="builder-card">
          <div className="step-tabs">
            <button
              type="button"
              className={`preset-pill ${step === 1 ? "active" : ""}`}
              onClick={() => setStep(1)}
            >
              1. Dunia &amp; Tema
            </button>
            <button
              type="button"
              className={`preset-pill ${step === 2 ? "active" : ""}`}
              onClick={() => setStep(2)}
            >
              2. Mempelai &amp; Acara
            </button>
            <button
              type="button"
              className={`preset-pill ${step === 3 ? "active" : ""}`}
              onClick={() => setStep(3)}
            >
              3. Kisah &amp; Amplop
            </button>
            <button
              type="button"
              className={`preset-pill ${step === 4 ? "active" : ""}`}
              onClick={() => setStep(4)}
            >
              4. Tamu &amp; Share
            </button>
          </div>

          {step === 1 && (
            <div>
              <div className="form-group">
                <label>Slug Subdomain Undangan ({inv.slug}.momently.web.id)</label>
                <input
                  type="text"
                  value={inv.slug}
                  onChange={(e) => updateInv({ slug: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label>Busana Pengantin (Modern vs Adat Jawa)</label>
                <div className="preset-pill-grid">
                  {ATTIRE_OPTIONS.map((a) => (
                    <button
                      key={a.key}
                      type="button"
                      className={`preset-pill ${
                        inv.attire_style === a.key ? "active" : ""
                      }`}
                      onClick={() =>
                        updateInv({ attire_style: a.key as AttireStyle })
                      }
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label>Latar Venue Pernikahan (8 Pilihan HD)</label>
                <div className="preset-pill-grid">
                  {VENUE_OPTIONS.map((v) => (
                    <button
                      key={v.key}
                      type="button"
                      className={`preset-pill ${
                        inv.venue_bg === v.key ? "active" : ""
                      }`}
                      onClick={() => updateInv({ venue_bg: v.key as VenueBgKey })}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label>Hewan Pendamping (Companion Pet)</label>
                <div className="preset-pill-grid">
                  {PET_OPTIONS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      className={`preset-pill ${
                        inv.companion_pet === p.key ? "active" : ""
                      }`}
                      onClick={() =>
                        updateInv({ companion_pet: p.key as CompanionPetKey })
                      }
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label>Tema Musik &amp; Instrumen</label>
                <div className="preset-pill-grid">
                  {(["gamelan", "romantis"] as MusicTheme[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`preset-pill ${
                        inv.music_theme === m ? "active" : ""
                      }`}
                      onClick={() => updateInv({ music_theme: m })}
                    >
                      {m === "gamelan"
                        ? "🎶 Gamelan & Angklung Jawa"
                        : "🎻 Biola & Gramofon Romantis"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <div className="form-group">
                <label>Nama Lengkap &amp; Panggilan Mempelai Pria</label>
                <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "8px" }}>
                  <input
                    type="text"
                    value={inv.groom_name}
                    onChange={(e) => updateInv({ groom_name: e.target.value })}
                    className="form-input"
                  />
                  <input
                    type="text"
                    value={inv.groom_nickname}
                    onChange={(e) =>
                      updateInv({ groom_nickname: e.target.value })
                    }
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Orang Tua &amp; Instagram Mempelai Pria</label>
                <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "8px" }}>
                  <input
                    type="text"
                    value={inv.groom_parents}
                    onChange={(e) => updateInv({ groom_parents: e.target.value })}
                    className="form-input"
                  />
                  <input
                    type="text"
                    placeholder="@instagram"
                    value={inv.groom_instagram}
                    onChange={(e) => updateInv({ groom_instagram: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Nama Lengkap &amp; Panggilan Mempelai Wanita</label>
                <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "8px" }}>
                  <input
                    type="text"
                    value={inv.bride_name}
                    onChange={(e) => updateInv({ bride_name: e.target.value })}
                    className="form-input"
                  />
                  <input
                    type="text"
                    value={inv.bride_nickname}
                    onChange={(e) =>
                      updateInv({ bride_nickname: e.target.value })
                    }
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Orang Tua &amp; Instagram Mempelai Wanita</label>
                <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "8px" }}>
                  <input
                    type="text"
                    value={inv.bride_parents}
                    onChange={(e) => updateInv({ bride_parents: e.target.value })}
                    className="form-input"
                  />
                  <input
                    type="text"
                    placeholder="@instagram"
                    value={inv.bride_instagram}
                    onChange={(e) => updateInv({ bride_instagram: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Tanggal Pernikahan &amp; Dress Code</label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                  <input
                    type="date"
                    value={inv.wedding_date}
                    onChange={(e) => updateInv({ wedding_date: e.target.value })}
                    className="form-input"
                  />
                  <input
                    type="text"
                    value={inv.dress_code}
                    onChange={(e) => updateInv({ dress_code: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Daftar Rangkaian Acara (Akad / Resepsi)</label>
                {bundle.events.map((ev, idx) => (
                  <div
                    key={ev.id}
                    style={{
                      background: "#101420",
                      border: "1px solid #323c59",
                      borderRadius: "8px",
                      padding: "10px",
                      marginBottom: "8px",
                      display: "grid",
                      gap: "6px",
                    }}
                  >
                    <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: "6px" }}>
                      <input
                        type="text"
                        placeholder="Nama Acara"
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
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                      <input
                        type="text"
                        placeholder="Nama Venue"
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
                        placeholder="Link Google Maps"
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
                      placeholder="Alamat Lengkap"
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
                <label>Kutipan / Doa Pembuka</label>
                <textarea
                  rows={3}
                  value={inv.opening_quote}
                  onChange={(e) => updateInv({ opening_quote: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label>Timeline Kisah Cinta (Babak 3)</label>
                {bundle.love_stories.map((st, idx) => (
                  <div
                    key={st.id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1.5fr 2fr",
                      gap: "6px",
                      marginBottom: "8px",
                    }}
                  >
                    <input
                      type="text"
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
                      placeholder="Judul Momen"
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
                <label>Rekening Amplop Digital &amp; Alamat Kado (Babak 6)</label>
                {bundle.gift_accounts.map((g, idx) => (
                  <div
                    key={g.id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr 1fr",
                      gap: "8px",
                      marginBottom: "8px",
                    }}
                  >
                    <input
                      type="text"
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
                <label>Tambah Daftar Tamu Undangan (Generator Link ?to=Nama)</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <input
                    type="text"
                    placeholder="Contoh: Bpk. Andi & Ibu"
                    value={newGuestName}
                    onChange={(e) => setNewGuestName(e.target.value)}
                    className="form-input"
                  />
                  <button
                    type="button"
                    className="preset-pill active"
                    onClick={handleAddGuest}
                  >
                    + Tambah
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "18px" }}>
                {bundle.guests.map((gst) => {
                  const shareLink = buildPublicInvitationUrl(inv.slug, gst.name);
                  return (
                    <div
                      key={gst.id}
                      style={{
                        background: "#101420",
                        border: "1px solid #323c59",
                        borderRadius: "10px",
                        padding: "10px 12px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "13px" }}>
                          {gst.name}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                          {shareLink}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `Kepada Yth. ${gst.name}, kami mengundang Anda ke pernikahan ${inv.groom_nickname} & ${inv.bride_nickname}: ${shareLink}`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="preset-pill active"
                        >
                          📲 Kirim WA
                        </a>
                        <button
                          type="button"
                          className="preset-pill"
                          onClick={() => handleDeleteGuest(gst.id)}
                          aria-label={`Hapus ${gst.name}`}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {bundle.rsvps.length > 0 && (
                <div className="form-group">
                  <label>Moderasi Ucapan &amp; RSVP Masuk ({bundle.rsvps.length})</label>
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {bundle.rsvps.map((r) => (
                      <div
                        key={r.id}
                        style={{
                          background: "#101420",
                          border: "1px solid #323c59",
                          borderRadius: "8px",
                          padding: "8px 10px",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          fontSize: "12px",
                        }}
                      >
                        <span>
                          <strong>{r.guest_name}</strong> ({r.attendance}, {r.pax} pax): “{r.message}”
                        </span>
                        <button
                          type="button"
                          className="preset-pill"
                          onClick={() => handleDeleteRsvp(r.id)}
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
        </div>

        {/* RIGHT: REAL-TIME RPG INVITATION PREVIEW */}
        <div>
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
