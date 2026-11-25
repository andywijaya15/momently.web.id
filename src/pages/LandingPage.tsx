import React, { useState } from "react";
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
  VenueBgKey,
} from "../types";

export interface LandingPageProps {
  onNavigate: (path: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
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
    <div className="site-container">
      <header className="site-navbar">
        <div className="site-brand">
          <img
            src={getAssetMeta("icon_rings").png}
            alt=""
            className="pixel-icon-md"
          />
          <span>MOMENTLY 2.5D</span>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <button
            type="button"
            className="preset-pill"
            onClick={() => onNavigate("/u/raka-nadya")}
          >
            🎮 Lihat Demo Layar Penuh
          </button>
          <button
            type="button"
            className="preset-pill active"
            onClick={() => onNavigate("/dashboard")}
          >
            ✨ Buat Undangan Sekarang
          </button>
        </div>
      </header>

      <main className="hero-grid">
        <div>
          <span className="rpg-quest-pill">
            ★ PLATFORM UNDANGAN PERNIKAHAN RPG 2.5D PERTAMA ★
          </span>
          <h1 className="hero-title">
            Undangan Pernikahan RPG 2.5D yang Berkesan &amp; Ramah Semua Usia
          </h1>
          <p
            style={{
              fontSize: "15.5px",
              lineHeight: 1.65,
              color: "#cbd5e1",
              marginBottom: "20px",
            }}
          >
            Bosan dengan undangan digital template yang itu-itu saja? Ajak tamu
            undanganmu melangkah masuk ke diorama pixel-art HD (Pendopo Jawa,
            Tepi Pantai, Kebun Teh, hingga Grand Ballroom) dengan alur{" "}
            <strong>Guided Story-Walk + 6-Icon Dock</strong> yang tetap mudah
            dibaca oleh orang tua dan keluarga.
          </p>

          <div className="builder-card" style={{ marginBottom: "20px" }}>
            <div
              style={{
                fontFamily: "var(--font-pixel)",
                fontSize: "9.5px",
                color: "var(--gold)",
                marginBottom: "10px",
              }}
            >
              🎨 COBA KUSTOMISASI LIVE DIORAMA DI SAMPING:
            </div>

            <div style={{ fontSize: "12px", color: "#9ba5be" }}>
              1. Pilih Busana Pengantin:
            </div>
            <div className="preset-pill-grid">
              {ATTIRE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className={`preset-pill ${attire === opt.key ? "active" : ""}`}
                  onClick={() => setAttire(opt.key)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div style={{ fontSize: "12px", color: "#9ba5be" }}>
              2. Pilih Latar Tempat Acara (8 Venue HD):
            </div>
            <div className="preset-pill-grid">
              {VENUE_OPTIONS.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  className={`preset-pill ${venueBg === v.key ? "active" : ""}`}
                  onClick={() => setVenueBg(v.key)}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <div style={{ fontSize: "12px", color: "#9ba5be" }}>
              3. Pilih Hewan Pendamping:
            </div>
            <div className="preset-pill-grid">
              {PET_OPTIONS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className={`preset-pill ${pet === p.key ? "active" : ""}`}
                  onClick={() => setPet(p.key)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* LIVE INTERACTIVE RPG INVITATION PLAYER */}
        <div>
          <InvitationPlayer
            bundle={previewBundle}
            guestName="Budi & Partner"
          />
        </div>
      </main>
    </div>
  );
};
