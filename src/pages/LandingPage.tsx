import React, { useState } from "react";
import { RpgDialogBox } from "../components/landing/RpgDialogBox";
import { WorldScene } from "../components/landing/WorldScene";
import { DEMO_BUNDLE } from "../db/seed";
import { getAssetMeta } from "../lib/assets";
import type { VenueBgKey } from "../types";

export interface LandingPageProps {
  onNavigate: (path: string) => void;
}

const HERO_VENUES: ReadonlyArray<{ label: string; key: VenueBgKey }> = [
  { label: "Danau", key: "venue_moonlit_lake_dock" },
  { label: "Pendopo", key: "venue_pendopo_courtyard" },
  { label: "Pantai", key: "venue_beach_ceremony" },
];

const GUEST_BENEFITS: ReadonlyArray<{
  title: string;
  description: string;
  icon: string;
}> = [
  {
    title: "Jadwal dan lokasi",
    description: "Lihat waktu acara dan buka lokasinya di Google Maps.",
    icon: "icon_map",
  },
  {
    title: "Konfirmasi hadir",
    description: "Kirim kabar kehadiran lewat undangan.",
    icon: "icon_envelope",
  },
  {
    title: "Buku tamu",
    description: "Tinggalkan ucapan dan doa untuk pasangan.",
    icon: "icon_story",
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const [venueBg, setVenueBg] = useState<VenueBgKey>("venue_moonlit_lake_dock");

  return (
    <div className="landing-world-root">
      <header className="world-hud-nav">
        <div className="world-hud-brand">
          <img
            src={getAssetMeta("icon_rings").png}
            alt=""
            className="pixel-icon-md"
          />
          <span>Momently</span>
        </div>
        <button
          type="button"
          className="world-header-cta"
          onClick={() => onNavigate("/dashboard")}
        >
          Buat Undangan
        </button>
      </header>

      <main>
        <WorldScene
          venue={venueBg}
          attire={DEMO_BUNDLE.invitation.attire_style}
          pet={DEMO_BUNDLE.invitation.companion_pet}
          active
          className="world-scene-hero"
        >
          <RpgDialogBox
            speaker="Momently"
            text="Buat undangan pernikahan pixel-art kalian"
            asHeading
            speedMs={0}
          >
            <p className="world-hero-sub">
              Pilih latarnya, bagikan undangannya, dan ajak tamu menjelajahi
              hari pernikahan kalian.
            </p>
            <div className="world-hero-actions">
              <button
                type="button"
                className="world-cta-primary"
                onClick={() => onNavigate("/dashboard")}
              >
                Buat Undangan
              </button>
              <button
                type="button"
                className="world-cta-secondary"
                onClick={() => onNavigate("/u/raka-nadya")}
              >
                Lihat Demo
              </button>
            </div>
          </RpgDialogBox>

          <div
            id="coba"
            role="group"
            aria-labelledby="coba-label"
            className="world-venue-switcher"
          >
            <span id="coba-label" className="world-venue-switcher-label">
              Coba latar
            </span>
            <div className="world-venue-switcher-pills">
              {HERO_VENUES.map((v) => {
                const selected = venueBg === v.key;
                return (
                  <button
                    key={v.key}
                    type="button"
                    aria-pressed={selected}
                    className={`world-venue-btn ${selected ? "active" : ""}`}
                    onClick={() => setVenueBg(v.key)}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>
        </WorldScene>

        <section
          className="world-benefits-section"
          aria-labelledby="benefits-heading"
        >
          <div className="world-benefits-container">
            <h2 id="benefits-heading" className="world-benefits-title">
              Yang bisa dilakukan tamu
            </h2>
            <div className="world-benefits-grid">
              {GUEST_BENEFITS.map((item) => (
                <article key={item.title} className="world-benefit-card">
                  <img
                    src={getAssetMeta(item.icon).png}
                    alt=""
                    className="pixel-icon-md"
                  />
                  <div>
                    <h3 className="world-benefit-heading">{item.title}</h3>
                    <p className="world-benefit-desc">{item.description}</p>
                  </div>
                </article>
              ))}
            </div>
            <div className="world-benefits-cta">
              <button
                type="button"
                className="world-header-cta"
                onClick={() => onNavigate("/dashboard")}
              >
                Buat Undangan
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="world-footer">
        <span>Momently — Undangan pernikahan digital pixel-art untuk dibagikan ke tamu.</span>
      </footer>
    </div>
  );
};
