import React, { useEffect, useState } from "react";
import { InvitationPlayer } from "../components/rpg/InvitationPlayer";
import { DEMO_BUNDLE } from "../db/seed";
import type { GuestAvatarKey, InvitationBundle, RsvpItem } from "../types";

export interface PublicInvitationPageProps {
  slug: string;
}

export const PublicInvitationPage: React.FC<PublicInvitationPageProps> = ({
  slug,
}) => {
  const [bundle, setBundle] = useState<InvitationBundle | null>(
    slug === "raka-nadya" ? DEMO_BUNDLE : null
  );
  const [loading, setLoading] = useState(slug !== "raka-nadya");
  const [error, setError] = useState<string | null>(null);

  const searchParams =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const guestName = searchParams.get("to") || "Tamu Kehormatan";
  const isPreview = searchParams.get("preview") === "1";

  useEffect(() => {
    let mounted = true;
    const url = `/api/public/invitations/${encodeURIComponent(slug)}${
      isPreview ? "?preview=1" : ""
    }`;
    fetch(url)
      .then(async (res) => {
        if (!res.ok) {
          if (slug === "raka-nadya") return DEMO_BUNDLE;
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Undangan tidak ditemukan.");
        }
        return res.json();
      })
      .then((data: InvitationBundle) => {
        if (mounted) {
          setBundle(data);
          setLoading(false);
        }
      })
      .catch((err: Error) => {
        if (mounted) {
          if (slug === "raka-nadya") {
            setBundle(DEMO_BUNDLE);
          } else {
            setError(err.message);
          }
          setLoading(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [slug, isPreview]);

  const handleSubmitRsvp = async (payload: {
    guest_name: string;
    attendance: "hadir" | "tidak_hadir" | "ragu";
    pax: number;
    message: string;
    avatar_key: GuestAvatarKey;
  }): Promise<RsvpItem | void> => {
    const res = await fetch(
      `/api/public/invitations/${encodeURIComponent(slug)}/rsvp`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    if (res.ok) {
      const data = await res.json();
      return data.rsvp as RsvpItem;
    }
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Gagal mengirim RSVP.");
  };

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-pixel)",
          color: "var(--gold)",
          fontSize: "11px",
        }}
      >
        Memuat Dunia Undangan...
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          textAlign: "center",
          gap: "12px",
        }}
      >
        <h1 style={{ fontFamily: "var(--font-serif)", fontSize: "34px" }}>
          Undangan Tidak Ditemukan
        </h1>
        <p style={{ color: "var(--text-muted)" }}>{error}</p>
        <a href="/" className="preset-pill active">
          Kembali ke Beranda Momently
        </a>
      </div>
    );
  }

  return (
    <main className="public-invitation-page">
      <InvitationPlayer
        bundle={bundle}
        guestName={guestName}
        onSubmitRsvp={handleSubmitRsvp}
      />
    </main>
  );
};
