import { html } from "hono/html";
import type { Invitation, RSVP } from "../db/types";
import type { Language, TranslateFn } from "../types";

export interface RSVPStats {
  view_count: number;
  total_rsvps: number;
  total_pax: number;
  hadir: number;
  tidak_hadir: number;
  ragu: number;
  daily_views: { view_date: string; count: number }[];
}

export function renderRSVPManagementPage(
  invitation: Invitation,
  stats: RSVPStats,
  rsvps: RSVP[],
  lang: Language = "en",
  t: TranslateFn = (k) => k
) {
  const isPaid = invitation.plan === "paid";

  return html`<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${t("rsvps.heading")}: ${invitation.title} — ${t("common.brand")}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --color-putty: #c4c3b6;
      --color-ink: #000000;
      --color-bone: #e7e5e4;
      --color-graphite: #595855;
      --color-vellum: #dfdcd5;
      --color-paper: #ffffff;
      --color-chalk: #ebebeb;
      --font-serif: 'Playfair Display', Georgia, serif;
      --font-sans: 'Plus Jakarta Sans', system-ui, sans-serif;
      --radius-cards: 9px;
      --radius-buttons: 28.8px;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--color-putty);
      color: var(--color-ink);
      font-family: var(--font-sans);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    header {
      background: var(--color-bone);
      border-bottom: 1px solid var(--color-vellum);
      padding: 16px 32px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .brand {
      font-family: var(--font-serif);
      font-size: 22px;
      font-weight: 600;
      text-decoration: none;
      color: var(--color-ink);
    }
    .nav-actions {
      display: flex;
      gap: 12px;
    }
    .btn-nav {
      font-size: 13px;
      color: var(--color-ink);
      text-decoration: none;
      padding: 6px 14px;
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-buttons);
      background: var(--color-paper);
    }
    main {
      flex: 1;
      max-width: 1100px;
      width: 100%;
      margin: 0 auto;
      padding: 32px 20px;
    }
    .header-section {
      margin-bottom: 28px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 16px;
    }
    .title-group h1 {
      font-family: var(--font-serif);
      font-size: 26px;
      font-weight: 500;
      margin-bottom: 4px;
    }
    .title-group p {
      color: var(--color-graphite);
      font-size: 14px;
    }
    /* Stat Cards Grid */
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 32px;
    }
    .stat-card {
      background: var(--color-bone);
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-cards);
      padding: 20px;
    }
    .stat-label {
      font-size: 13px;
      font-weight: 500;
      color: var(--color-graphite);
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .stat-value {
      font-family: var(--font-serif);
      font-size: 32px;
      font-weight: 600;
      color: var(--color-ink);
    }
    .stat-desc {
      font-size: 12.5px;
      color: var(--color-graphite);
      margin-top: 4px;
    }
    /* Controls & Table */
    .card-main {
      background: var(--color-paper);
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-cards);
      padding: 24px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.03);
    }
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
      flex-wrap: wrap;
      gap: 12px;
    }
    .card-header h2 {
      font-family: var(--font-serif);
      font-size: 20px;
      font-weight: 500;
    }
    .btn-export {
      background: var(--color-ink);
      color: var(--color-paper);
      padding: 8px 18px;
      border-radius: var(--radius-buttons);
      font-size: 13px;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: none;
      cursor: pointer;
    }
    .btn-export.locked {
      background: #9ca3af;
      cursor: not-allowed;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13.5px;
      text-align: left;
    }
    th {
      background: var(--color-bone);
      padding: 12px 14px;
      font-weight: 600;
      color: var(--color-graphite);
      border-bottom: 1px solid var(--color-vellum);
    }
    td {
      padding: 14px;
      border-bottom: 1px solid var(--color-vellum);
      vertical-align: top;
    }
    tr:last-child td {
      border-bottom: none;
    }
    .badge {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
    }
    .badge-hadir { background: #dcfce7; color: #15803d; }
    .badge-tidak_hadir { background: #fee2e2; color: #b91c1c; }
    .badge-ragu { background: #fef9c3; color: #a16207; }
    .badge-hidden { background: #f3f4f6; color: #6b7280; border: 1px solid #d1d5db; }
    .actions-cell {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .btn-action {
      background: var(--color-bone);
      border: 1px solid var(--color-vellum);
      border-radius: 4px;
      padding: 4px 8px;
      font-size: 11.5px;
      cursor: pointer;
      color: var(--color-ink);
    }
    .btn-action.danger {
      color: #b91c1c;
    }
    .empty-state {
      padding: 48px;
      text-align: center;
      color: var(--color-graphite);
    }
    .lang-switch {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      font-weight: 500;
      color: var(--color-graphite);
    }
    .lang-switch a {
      text-decoration: none;
      color: var(--color-graphite);
      padding: 3px 6px;
      border-radius: 4px;
      transition: all 0.2s ease;
    }
    .lang-switch a.active-lang {
      font-weight: 700;
      color: var(--color-ink);
      background: rgba(0, 0, 0, 0.08);
    }
  </style>
</head>
<body>
  <header>
    <a href="/" class="brand">${t("common.brand")}</a>
    <div class="nav-actions" style="display: flex; align-items: center; gap: 12px;">
      <div class="lang-switch">
        <a href="?lang=en" class="${lang === 'en' ? 'active-lang' : ''}">EN</a>
        <span>|</span>
        <a href="?lang=id" class="${lang === 'id' ? 'active-lang' : ''}">ID</a>
      </div>
      <a href="/dashboard" class="btn-nav">${t("rsvps.back_dashboard")}</a>
      <a href="https://${invitation.slug}.momently.web.id" target="_blank" class="btn-nav">${t("rsvps.open_public")}</a>
    </div>
  </header>

  <main>
    <div class="header-section">
      <div class="title-group">
        <h1>${t("rsvps.heading")}</h1>
        <p>${invitation.title} — <strong>https://${invitation.slug}.momently.web.id</strong></p>
      </div>
      <div>
        ${
          isPaid
            ? html`<a href="/api/invitations/${invitation.id}/export-csv" class="btn-export">⬇ ${t("rsvps.export_csv")}</a>`
            : html`<button class="btn-export locked" onclick="alert('${lang === 'id' ? 'Fitur ekspor CSV khusus untuk paket Paid.' : 'CSV export is available for Paid plans only.'}')">🔒 ${t("rsvps.export_csv")}</button>`
        }
      </div>
    </div>

    <!-- 4 Kartu Statistik -->
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">${lang === 'id' ? 'Total Dilihat' : 'Total Views'}</div>
        <div class="stat-value">${stats.view_count}</div>
        <div class="stat-desc">${lang === 'id' ? 'Kunjungan halaman publik' : 'Public page visits'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${t("rsvps.stats_attending")}</div>
        <div class="stat-value" style="color: #15803d;">${stats.hadir}</div>
        <div class="stat-desc">${lang === 'id' ? `Estimasi ${stats.total_pax} orang (pax)` : `Est. ${stats.total_pax} guests (pax)`}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${t("rsvps.stats_not_attending")}</div>
        <div class="stat-value" style="color: #b91c1c;">${stats.tidak_hadir}</div>
        <div class="stat-desc">${lang === 'id' ? 'Konfirmasi berhalangan' : 'Unable to attend'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${lang === 'id' ? 'Masih Ragu' : 'Undecided'}</div>
        <div class="stat-value" style="color: #a16207;">${stats.ragu}</div>
        <div class="stat-desc">${lang === 'id' ? 'Belum dapat memastikan' : 'Pending decision'}</div>
      </div>
    </div>

    <!-- Tabel Buku Tamu & Moderasi -->
    <div class="card-main">
      <div class="card-header">
        <h2>${t("rsvps.wishes_title")} (${rsvps.length})</h2>
      </div>

      ${
        rsvps.length === 0
          ? html`<div class="empty-state">${t("rsvps.no_wishes")}</div>`
          : html`
        <div style="overflow-x: auto;">
          <table>
            <thead>
              <tr>
                <th>${t("rsvps.col_name")}</th>
                <th>${t("rsvps.col_attendance")}</th>
                <th>${t("rsvps.col_pax")}</th>
                <th>${lang === 'id' ? 'Pesan / Doa Restu' : 'Message / Blessings'}</th>
                <th>${t("common.status")}</th>
                <th>${lang === 'id' ? 'Waktu' : 'Date'}</th>
                <th>${lang === 'id' ? 'Moderasi' : 'Moderation'}</th>
              </tr>
            </thead>
            <tbody>
              ${rsvps.map((r) => {
                const dateStr = new Date(r.created_at).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const badgeClass =
                  r.attendance === "hadir"
                    ? "badge-hadir"
                    : r.attendance === "tidak_hadir"
                    ? "badge-tidak_hadir"
                    : "badge-ragu";

                return html`
                  <tr id="rsvp-row-${r.id}">
                    <td><strong>${r.guest_name}</strong></td>
                    <td><span class="badge ${badgeClass}">${r.attendance.replace("_", " ")}</span></td>
                    <td>${r.total_people} orang</td>
                    <td style="max-width: 320px; word-break: break-word;">
                      ${r.message ? r.message : html`<em style="color: var(--color-graphite);">- Tidak ada pesan -</em>`}
                    </td>
                    <td>
                      <span id="badge-status-${r.id}" class="badge ${r.is_hidden ? "badge-hidden" : "badge-hadir"}">
                        ${r.is_hidden ? "Disembunyikan" : "Tampil Publik"}
                      </span>
                    </td>
                    <td style="font-size: 12px; color: var(--color-graphite);">${dateStr}</td>
                    <td>
                      <div class="actions-cell">
                        <button class="btn-action" onclick="toggleHide('${invitation.id}', '${r.id}', ${r.is_hidden})">
                          ${r.is_hidden ? "Tampilkan" : "Sembunyikan"}
                        </button>
                        <button class="btn-action danger" onclick="deleteRsvp('${invitation.id}', '${r.id}')">
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                `;
              })}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  </main>

  <script>
    async function toggleHide(invitationId, rsvpId, currentHidden) {
      const newHidden = currentHidden ? 0 : 1;
      try {
        const res = await fetch('/api/invitations/' + invitationId + '/rsvps/' + rsvpId + '/hide', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ is_hidden: newHidden })
        });
        const data = await res.json();
        if (data.success) {
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal mengubah status tampil.');
        }
      } catch {
        alert('Terjadi kesalahan jaringan.');
      }
    }

    async function deleteRsvp(invitationId, rsvpId) {
      if (!confirm('Hapus konfirmasi RSVP dan doa restu ini?')) return;
      try {
        const res = await fetch('/api/invitations/' + invitationId + '/rsvps/' + rsvpId, {
          method: 'DELETE'
        });
        const data = await res.json();
        if (data.success) {
          const row = document.getElementById('rsvp-row-' + rsvpId);
          if (row) row.remove();
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal menghapus.');
        }
      } catch {
        alert('Terjadi kesalahan jaringan.');
      }
    }
  </script>
</body>
</html>`;
}
