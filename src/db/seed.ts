import type { Client } from "@libsql/client";
import type { InvitationBundle } from "../types";

export const DEMO_BUNDLE: InvitationBundle = {
  invitation: {
    id: "inv-demo-raka-nadya",
    user_id: "usr-demo-owner",
    slug: "raka-nadya",
    status: "published",
    venue_bg: "venue_pendopo_courtyard",
    attire_style: "adat",
    companion_pet: "pet_bunny_ringbearer",
    music_theme: "gamelan",
    music_url: null,
    groom_name: "Raka Pratama, S.T.",
    groom_nickname: "Raka",
    groom_parents: "Putra Pertama Bpk. H. Hendra Wijaya & Ibu Hj. Siti Aminah",
    groom_instagram: "@rakapratama",
    groom_photo_url: null,
    bride_name: "Nadya Kusuma, S.Ds.",
    bride_nickname: "Nadya",
    bride_parents: "Putri Kedua Bpk. Ir. Bambang Kusuma & Ibu Dra. Ratna Sari",
    bride_instagram: "@nadyakusuma",
    bride_photo_url: null,
    wedding_date: "2026-12-20",
    opening_quote:
      "Dan di antara tanda-tanda kebesaran-Nya ialah Dia menciptakan pasangan-pasangan untukmu dari jenismu sendiri, agar kamu cenderung dan merasa tenteram kepadanya.",
    dress_code: "Batik / Kebaya Nusantara (Nuansa Earth Tone & Gold)",
    livestream_url: "https://youtube.com/live/momently-raka-nadya",
    shuttle_info: "Shuttle bus tersedia dari Lobby Hotel Royal Ambarrukmo setiap 30 menit",
    wheelchair_accessible: 1,
    views_count: 142,
    published_at: "2026-11-25T00:00:00.000Z",
    created_at: "2026-11-25T00:00:00.000Z",
    updated_at: "2026-11-25T00:00:00.000Z",
  },
  events: [
    {
      id: "evt-demo-1",
      invitation_id: "inv-demo-raka-nadya",
      title: "Akad Nikah & Panggih Adat",
      event_date: "2026-12-20",
      start_time: "08:30 WIB",
      end_time: "10:30 WIB",
      venue_name: "Pendopo Agung Royal Ambarrukmo",
      address: "Jl. Laksda Adisucipto No. 81, Sleman, Yogyakarta",
      map_url: "https://maps.google.com/?q=Pendopo+Royal+Ambarrukmo+Yogyakarta",
      sort_order: 0,
    },
    {
      id: "evt-demo-2",
      invitation_id: "inv-demo-raka-nadya",
      title: "Resepsi & Pahargyan Agung",
      event_date: "2026-12-20",
      start_time: "18:30 WIB",
      end_time: "21:00 WIB",
      venue_name: "Kasultanan Ballroom & Garden Courtyard",
      address: "Jl. Laksda Adisucipto No. 81, Sleman, Yogyakarta",
      map_url: "https://maps.google.com/?q=Pendopo+Royal+Ambarrukmo+Yogyakarta",
      sort_order: 1,
    },
  ],
  love_stories: [
    {
      id: "ls-demo-1",
      invitation_id: "inv-demo-raka-nadya",
      period: "Oktober 2021",
      title: "Pertemuan Pertama di Pameran Arsitektur",
      story:
        "Berawal dari diskusi hangat tentang desain bangunan kolonial dan secangkir kopi susu gula aren di Yogyakarta.",
      sort_order: 0,
    },
    {
      id: "ls-demo-2",
      invitation_id: "inv-demo-raka-nadya",
      period: "Mei 2025",
      title: "Lamaran & Restu Kedua Keluarga",
      story:
        "Raka datang bersama keluarga besar untuk meminang Nadya dalam suasana hangat penuh haru dan doa restu.",
      sort_order: 1,
    },
    {
      id: "ls-demo-3",
      invitation_id: "inv-demo-raka-nadya",
      period: "Desember 2026",
      title: "Melangkah Menuju Pelaminan",
      story:
        "Kami mengikat janji suci untuk memulai petualangan seumur hidup bersama, ditemani doa keluarga dan sahabat.",
      sort_order: 2,
    },
  ],
  gallery_photos: [
    {
      id: "gal-demo-1",
      invitation_id: "inv-demo-raka-nadya",
      url: "/assets/backgrounds/venue_pendopo_courtyard.png",
      caption: "Sesi Prewedding di Pelataran Pendopo",
      sort_order: 0,
    },
    {
      id: "gal-demo-2",
      invitation_id: "inv-demo-raka-nadya",
      url: "/assets/backgrounds/venue_tea_garden.png",
      caption: "Pagi Berkabus di Kebun Teh",
      sort_order: 1,
    },
    {
      id: "gal-demo-3",
      invitation_id: "inv-demo-raka-nadya",
      url: "/assets/backgrounds/venue_moonlit_lake_dock.png",
      caption: "Senja di Dermaga Danau",
      sort_order: 2,
    },
    {
      id: "gal-demo-4",
      invitation_id: "inv-demo-raka-nadya",
      url: "/assets/backgrounds/venue_lantern_courtyard.png",
      caption: "Malam Lampion Kota Tua",
      sort_order: 3,
    },
  ],
  gift_accounts: [
    {
      id: "gift-demo-1",
      invitation_id: "inv-demo-raka-nadya",
      bank_name: "Bank BCA",
      account_number: "8291049211",
      account_holder: "Raka Pratama",
      qris_url: null,
      shipping_address: "Jl. Kaliurang Km 7.5, Perum Griya Asri Blok B-12, Sleman, Yogyakarta",
      sort_order: 0,
    },
    {
      id: "gift-demo-2",
      invitation_id: "inv-demo-raka-nadya",
      bank_name: "Bank Mandiri",
      account_number: "1370019283741",
      account_holder: "Nadya Kusuma",
      qris_url: null,
      shipping_address: "Jl. Kaliurang Km 7.5, Perum Griya Asri Blok B-12, Sleman, Yogyakarta",
      sort_order: 1,
    },
  ],
  guests: [
    {
      id: "gst-demo-1",
      invitation_id: "inv-demo-raka-nadya",
      name: "Budi Santoso & Partner",
      phone: "6281234567890",
      group_name: "Sahabat Kampus",
      guest_code: "VIP-001",
      opened_at: null,
      created_at: "2026-11-25T00:00:00.000Z",
    },
    {
      id: "gst-demo-2",
      invitation_id: "inv-demo-raka-nadya",
      name: "Keluarga Besar Bpk. Djarot",
      phone: "6281298765432",
      group_name: "Keluarga",
      guest_code: "VIP-002",
      opened_at: null,
      created_at: "2026-11-25T00:00:00.000Z",
    },
  ],
  rsvps: [
    {
      id: "rsvp-demo-1",
      invitation_id: "inv-demo-raka-nadya",
      guest_name: "Dimas & Anisa",
      attendance: "hadir",
      pax: 2,
      message: "Selamat menempuh hidup baru Raka & Nadya! Undangannya unik dan berkesan banget, sampai ketemu di Jogja!",
      avatar_key: "guest_man_batik",
      is_hidden: 0,
      created_at: "2026-11-25T01:00:00.000Z",
    },
    {
      id: "rsvp-demo-2",
      invitation_id: "inv-demo-raka-nadya",
      guest_name: "Tante Dewi & Keluarga",
      attendance: "hadir",
      pax: 3,
      message: "Semoga menjadi keluarga yang sakinah, mawaddah, warahmah. Lancar sampai hari H ya nak!",
      avatar_key: "guest_elder_hijab",
      is_hidden: 0,
      created_at: "2026-11-25T02:00:00.000Z",
    },
  ],
};

export async function seedDemoData(
  db: Client,
  force = false
): Promise<{ userId: string; invitationId: string; slug: string }> {
  const inv = DEMO_BUNDLE.invitation;
  if (!force) {
    const existing = await db.execute({
      sql: "SELECT id FROM invitations WHERE id = ? LIMIT 1",
      args: [inv.id],
    });
    if (existing.rows.length > 0) {
      return { userId: inv.user_id, invitationId: inv.id, slug: inv.slug };
    }
  }
  await db.execute({
    sql: `INSERT OR IGNORE INTO users (id, email, password_hash, name, role, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [
      inv.user_id,
      "demo@momently.web.id",
      "pbkdf2:demo",
      "Raka & Nadya",
      "admin",
      inv.created_at,
    ],
  });

  await db.execute({
    sql: `INSERT OR REPLACE INTO invitations (
      id, user_id, slug, status, venue_bg, attire_style, companion_pet, music_theme, music_url,
      groom_name, groom_nickname, groom_parents, groom_instagram, groom_photo_url,
      bride_name, bride_nickname, bride_parents, bride_instagram, bride_photo_url,
      wedding_date, opening_quote, dress_code, livestream_url, shuttle_info, wheelchair_accessible,
      views_count, published_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      inv.id,
      inv.user_id,
      inv.slug,
      inv.status,
      inv.venue_bg,
      inv.attire_style,
      inv.companion_pet,
      inv.music_theme,
      inv.music_url,
      inv.groom_name,
      inv.groom_nickname,
      inv.groom_parents,
      inv.groom_instagram,
      inv.groom_photo_url,
      inv.bride_name,
      inv.bride_nickname,
      inv.bride_parents,
      inv.bride_instagram,
      inv.bride_photo_url,
      inv.wedding_date,
      inv.opening_quote,
      inv.dress_code,
      inv.livestream_url,
      inv.shuttle_info,
      inv.wheelchair_accessible,
      inv.views_count,
      inv.published_at,
      inv.created_at,
      inv.updated_at,
    ],
  });

  for (const e of DEMO_BUNDLE.events) {
    await db.execute({
      sql: `INSERT OR REPLACE INTO events (id, invitation_id, title, event_date, start_time, end_time, venue_name, address, map_url, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [e.id, e.invitation_id, e.title, e.event_date, e.start_time, e.end_time, e.venue_name, e.address, e.map_url, e.sort_order],
    });
  }

  for (const s of DEMO_BUNDLE.love_stories) {
    await db.execute({
      sql: `INSERT OR REPLACE INTO love_stories (id, invitation_id, period, title, story, sort_order)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [s.id, s.invitation_id, s.period, s.title, s.story, s.sort_order],
    });
  }

  for (const p of DEMO_BUNDLE.gallery_photos) {
    await db.execute({
      sql: `INSERT OR REPLACE INTO gallery_photos (id, invitation_id, url, caption, sort_order)
            VALUES (?, ?, ?, ?, ?)`,
      args: [p.id, p.invitation_id, p.url, p.caption, p.sort_order],
    });
  }

  for (const g of DEMO_BUNDLE.gift_accounts) {
    await db.execute({
      sql: `INSERT OR REPLACE INTO gift_accounts (id, invitation_id, bank_name, account_number, account_holder, qris_url, shipping_address, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [g.id, g.invitation_id, g.bank_name, g.account_number, g.account_holder, g.qris_url, g.shipping_address, g.sort_order],
    });
  }

  for (const gst of DEMO_BUNDLE.guests) {
    await db.execute({
      sql: `INSERT OR REPLACE INTO guests (id, invitation_id, name, phone, group_name, guest_code, opened_at, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [gst.id, gst.invitation_id, gst.name, gst.phone, gst.group_name, gst.guest_code, gst.opened_at, gst.created_at],
    });
  }

  for (const r of DEMO_BUNDLE.rsvps) {
    await db.execute({
      sql: `INSERT OR REPLACE INTO rsvps (id, invitation_id, guest_name, attendance, pax, message, avatar_key, is_hidden, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [r.id, r.invitation_id, r.guest_name, r.attendance, r.pax, r.message, r.avatar_key, r.is_hidden, r.created_at],
    });
  }

  return { userId: inv.user_id, invitationId: inv.id, slug: inv.slug };
}
