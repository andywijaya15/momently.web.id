import React, { useState } from "react";
import { InvitationPlayer } from "../components/rpg/InvitationPlayer";
import { RpgDialogBox } from "../components/landing/RpgDialogBox";
import { WorldScene } from "../components/landing/WorldScene";
import { useActiveScene } from "../components/landing/useActiveScene";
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
  VenueBgKey,
} from "../types";

export interface LandingPageProps {
  onNavigate: (path: string) => void;
}

const JOURNEY_SCENES: ReadonlyArray<{
  venue: VenueBgKey;
  attire: AttireStyle;
  pet: CompanionPetKey;
  badge: string;
  speaker: string;
  text: string;
}> = [
  {
    venue: "venue_pendopo_courtyard",
    attire: "adat",
    pet: "pet_bunny_ringbearer",
    badge: "PETA I • PELATARAN PENDOPO AGUNG",
    speaker: "ALUR 6 BABAK & DOCK RAMAH KELUARGA",
    text: "Bukan sekadar gulir teks biasa. Tamu melangkah melewati 6 babak cerita—dari Pelaminan, Jadwal & Google Maps, Kisah Cinta, hingga Amplop Digital—lengkap dengan 6-Icon Quick Dock yang mudah dibuka oleh orang tua.",
  },
  {
    venue: "venue_beach_ceremony",
    attire: "modern",
    pet: "pet_bird_loveletter",
    badge: "PETA II • TEPI PANTAI TROPIS",
    speaker: "TAMU RSVP MUNCUL SEBAGAI KARAKTER",
    text: "Setiap tamu yang mengisi konfirmasi kehadiran dan doa restu dapat memilih avatar pixel-art mereka sendiri untuk ikut hadir meramaikan pelataran pernikahanmu.",
  },
  {
    venue: "venue_art_deco_ballroom",
    attire: "modern",
    pet: "pet_cat_flowercrown",
    badge: "PETA III • GRAND ART DECO BALLROOM",
    speaker: "8 DUNIA VENUE HD • ADAT & MODERN",
    text: "Dari Pendopo Jawa, Dermaga Danau Malam, Rumah Kaca Anggrek, hingga Grand Ballroom. Padukan latar tempat, busana Adat/Modern, musik Gamelan/Biola, dan hewan pendamping sesuai kisahmu.",
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const { activeIndex, registerScene } = useActiveScene(JOURNEY_SCENES.length);

  const [venueBg, setVenueBg] = useState<VenueBgKey>(
    DEMO_BUNDLE.invitation.venue_bg
  );
  const [attire, setAttire] = useState<AttireStyle>(
    DEMO_BUNDLE.invitation.attire_style
  );
  const [pet, setPet] = useState<CompanionPetKey>(
    DEMO_BUNDLE.invitation.companion_pet
  );

  const previewBundle: InvitationBundle = {
    ...DEMO_BUNDLE,
    invitation: {
      ...DEMO_BUNDLE.invitation,
      venue_bg: venueBg,
      attire_style: attire,
      companion_pet: pet,
    },
  };

  return (
    <div className="landing-world-root">
      {/* FLOATING RPG HUD NAVBAR */}
      <header className="world-hud-nav">
        <div className="world-hud-brand">
          <img
            src={getAssetMeta("icon_rings").png}
            alt=""
            className="pixel-icon-md"
          />
          <span>MOMENTLY</span>
        </div>
        <nav className="world-hud-links" aria-label="Navigasi Utama">
          <a href="#coba" className="world-hud-link">
            Coba Tema
          </a>
          <button
            type="button"
            className="preset-pill"
            onClick={() => onNavigate("/u/raka-nadya")}
          >
            ▶ Lihat Demo
          </button>
          <button
            type="button"
            className="preset-pill active"
            onClick={() => onNavigate("/dashboard")}
          >
            Buat Undangan
          </button>
        </nav>
      </header>

      <main>
        {/* 1. FULL-SCREEN HERO DIORAMA */}
        <WorldScene
          venue={venueBg}
          attire={attire}
          pet={pet}
          active
          className="world-scene-hero"
        >
          <div className="world-hero-top-tag">
            <span className="rpg-quest-pill">
              ★ UNDANGAN PERNIKAHAN PIXEL-ART 2.5D ★
            </span>
          </div>

          <RpgDialogBox
            speaker="MOMENTLY"
            text="Undangan pernikahan yang bisa dijelajahi tamu. Ajak mereka masuk ke dunia pernikahanmu."
            asHeading
          >
            <button
              type="button"
              className="world-cta-primary"
              onClick={() => onNavigate("/u/raka-nadya")}
            >
              ▶ Lihat Demo
            </button>
            <button
              type="button"
              className="world-cta-secondary"
              onClick={() => onNavigate("/dashboard")}
            >
              ✨ Buat Undangan
            </button>
            <a href="#coba" className="world-cta-ghost">
              🎨 Ganti Venue &amp; Busana ▾
            </a>
          </RpgDialogBox>
        </WorldScene>

        {/* 2. 3-SCENE SCROLL JOURNEY */}
        <div className="world-journey-track" aria-label="Perjalanan Dunia Undangan">
          {JOURNEY_SCENES.map((sc, idx) => (
            <WorldScene
              key={sc.venue}
              sceneRef={registerScene(idx)}
              venue={sc.venue}
              attire={sc.attire}
              pet={sc.pet}
              active={activeIndex === idx}
              className="world-scene-step"
            >
              <div className="world-step-badge">{sc.badge}</div>
              <RpgDialogBox speaker={sc.speaker} text={sc.text}>
                <a
                  href="#coba"
                  className="world-cta-secondary"
                  onClick={() => {
                    setVenueBg(sc.venue);
                    setAttire(sc.attire);
                    setPet(sc.pet);
                  }}
                >
                  Coba Venue Ini ▾
                </a>
                <button
                  type="button"
                  className="world-cta-primary"
                  onClick={() => onNavigate("/dashboard")}
                >
                  Pakai Tema Ini ▸
                </button>
              </RpgDialogBox>
            </WorldScene>
          ))}
        </div>

        {/* 3. INTERACTIVE "COBA SENDIRI" SECTION WITH 8 VENUE THUMBNAIL CARDS */}
        <section id="coba" className="world-try-section">
          <div className="world-try-container">
            <div className="world-try-header">
              <span className="rpg-quest-pill">★ CUSTOMIZE YOUR WORLD ★</span>
              <h2 className="world-try-title">
                Coba Sendiri Dunia Pernikahanmu
              </h2>
              <p className="world-try-sub">
                Klik salah satu dari 8 latar venue pixel-art HD di bawah untuk
                melihat perubahan langsung pada undangan interaktif di samping.
              </p>
            </div>

            <div className="world-try-grid">
              <div className="world-picker-panel">
                <div className="world-picker-group">
                  <div className="world-picker-label">
                    1. Pilih Latar Tempat Acara (8 Venue HD)
                  </div>
                  <div className="venue-card-grid">
                    {VENUE_OPTIONS.map((v) => {
                      const selected = venueBg === v.key;
                      return (
                        <button
                          key={v.key}
                          type="button"
                          aria-pressed={selected}
                          className={`venue-thumb-card ${
                            selected ? "active" : ""
                          }`}
                          onClick={() => setVenueBg(v.key)}
                        >
                          <div
                            className="venue-thumb-img"
                            style={{
                              backgroundImage: `url(${getAssetMeta(v.key).png})`,
                            }}
                          />
                          <span className="venue-thumb-name">{v.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="world-picker-group">
                  <div className="world-picker-label">
                    2. Pilih Busana Pengantin
                  </div>
                  <div className="preset-pill-grid">
                    {ATTIRE_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        aria-pressed={attire === opt.key}
                        className={`preset-pill ${
                          attire === opt.key ? "active" : ""
                        }`}
                        onClick={() => setAttire(opt.key)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="world-picker-group">
                  <div className="world-picker-label">
                    3. Pilih Hewan Pendamping
                  </div>
                  <div className="preset-pill-grid">
                    {PET_OPTIONS.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        aria-pressed={pet === p.key}
                        className={`preset-pill ${
                          pet === p.key ? "active" : ""
                        }`}
                        onClick={() => setPet(p.key)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="world-preview-column">
                <InvitationPlayer
                  compact
                  bundle={previewBundle}
                  guestName="Budi & Partner"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 4. CLOSING CTA & FOOTER */}
        <section className="world-closing-section">
          <div className="world-closing-inner">
            <RpgDialogBox
              speaker="MULAI PETUALANGANMU"
              text="Siap membuat undangan pernikahan yang dikenang semua tamu? Rakit dunia undanganmu dalam 4 langkah mudah."
            >
              <button
                type="button"
                className="world-cta-primary"
                onClick={() => onNavigate("/dashboard")}
              >
                ✨ Buat Undangan Sekarang
              </button>
              <button
                type="button"
                className="world-cta-secondary"
                onClick={() => onNavigate("/u/raka-nadya")}
              >
                ▶ Lihat Demo Raka &amp; Nadya
              </button>
            </RpgDialogBox>
          </div>
        </section>
      </main>

      <footer className="world-footer">
        <span>© Momently — Platform Undangan Pernikahan Pixel-Art 2.5D</span>
      </footer>
    </div>
  );
};
