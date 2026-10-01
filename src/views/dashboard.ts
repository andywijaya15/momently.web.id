import { html } from "hono/html";
import type { User, Invitation } from "../db/types";
import type { Language, TranslateFn } from "../types";

export function renderDashboardPage(
  user: User,
  invitations: (Invitation & {
    template_name?: string;
    remaining_days?: number;
    public_url?: string;
  })[],
  templates: { id: string; name: string; description: string | null }[],
  lang: Language = "en",
  t: TranslateFn = (k) => k
) {
  return html`<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${t("dashboard.title")}</title>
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
      --font-serif: 'Playfair Display', Georgia, serif;
      --font-sans: 'Plus Jakarta Sans', system-ui, sans-serif;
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
    .user-info {
      display: flex;
      align-items: center;
      gap: 16px;
      font-size: 14px;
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
    .btn-logout {
      background: none;
      border: 1px solid var(--color-ink);
      color: var(--color-ink);
      padding: 6px 16px;
      border-radius: 20px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
      transition: background 0.2s;
    }
    .btn-logout:hover {
      background: var(--color-ink);
      color: var(--color-paper);
    }
    main {
      max-width: 1100px;
      width: 100%;
      margin: 40px auto;
      padding: 0 24px;
      flex: 1;
    }
    .dashboard-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 32px;
      flex-wrap: wrap;
      gap: 16px;
    }
    h1 {
      font-family: var(--font-serif);
      font-size: 32px;
      font-weight: 600;
    }
    .btn-primary {
      background: var(--color-ink);
      color: var(--color-paper);
      padding: 12px 24px;
      border-radius: 28.8px;
      text-decoration: none;
      font-size: 14px;
      font-weight: 500;
      border: none;
      cursor: pointer;
      display: inline-block;
    }
    .card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 24px;
    }
    .card {
      background: var(--color-bone);
      border-radius: 9px;
      padding: 24px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: 1px solid var(--color-vellum);
    }
    .badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .badge-active { background: #dcfce7; color: #166534; }
    .badge-draft { background: #fef3c7; color: #92400e; }
    .badge-expired { background: #fee2e2; color: #991b1b; }
    .inv-title {
      font-family: var(--font-serif);
      font-size: 20px;
      margin: 12px 0 6px;
    }
    .inv-slug {
      font-size: 13px;
      color: var(--color-graphite);
      margin-bottom: 16px;
      word-break: break-all;
    }
    .inv-meta {
      font-size: 13px;
      color: var(--color-graphite);
      margin-bottom: 20px;
    }
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .btn-sm {
      padding: 8px 14px;
      font-size: 12px;
      border-radius: 20px;
      text-decoration: none;
      font-weight: 500;
      cursor: pointer;
      border: 1px solid var(--color-ink);
      background: transparent;
      color: var(--color-ink);
    }
    .btn-sm.fill {
      background: var(--color-ink);
      color: var(--color-paper);
    }
    .btn-sm.danger {
      border-color: #dc2626;
      color: #dc2626;
    }
    .empty-state {
      background: var(--color-bone);
      border-radius: 9px;
      padding: 60px 24px;
      text-align: center;
      border: 1px solid var(--color-vellum);
    }
    .empty-state h3 {
      font-family: var(--font-serif);
      font-size: 22px;
      margin-bottom: 8px;
    }
    .empty-state p {
      color: var(--color-graphite);
      font-size: 14px;
      margin-bottom: 24px;
    }
    /* Modal */
    .modal {
      display: none;
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.5);
      align-items: center;
      justify-content: center;
      padding: 20px;
      z-index: 1000;
    }
    .modal-content {
      background: var(--color-bone);
      border-radius: 9px;
      padding: 32px;
      max-width: 500px;
      width: 100%;
      border: 1px solid var(--color-vellum);
    }
    .form-group {
      margin-bottom: 16px;
    }
    .form-group label {
      display: block;
      font-size: 13px;
      font-weight: 500;
      margin-bottom: 6px;
    }
    .form-group input, .form-group select {
      width: 100%;
      padding: 10px 14px;
      border-radius: 6px;
      border: 1px solid var(--color-vellum);
      background: var(--color-paper);
      font-family: inherit;
      font-size: 14px;
    }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 24px;
    }
  </style>
</head>
<body>
  <header>
    <a href="/" class="brand">${t("common.brand")}</a>
    <div class="user-info">
      <div class="lang-switch">
        <a href="?lang=en" class="${lang === 'en' ? 'active-lang' : ''}">EN</a>
        <span>|</span>
        <a href="?lang=id" class="${lang === 'id' ? 'active-lang' : ''}">ID</a>
      </div>
      <a href="/dashboard/transactions" style="font-size: 13px; color: var(--color-ink); text-decoration: none; padding: 6px 14px; border: 1px solid var(--color-vellum); border-radius: 20px; background: var(--color-paper);">${lang === 'id' ? 'Riwayat Transaksi' : 'Transactions'}</a>
      <span>${t("dashboard.welcome", { name: user.name })}</span>
      <form action="/auth/logout" method="POST" style="display:inline;">
        <button type="submit" class="btn-logout">${t("nav.logout")}</button>
      </form>
    </div>
  </header>

  <main>
    <div class="dashboard-header">
      <div>
        <h1>${t("dashboard.heading")}</h1>
        <p style="color: var(--color-graphite); font-size: 14px;">${t("dashboard.create_desc")}</p>
      </div>
      <button class="btn-primary" onclick="openCreateModal()">+ ${t("dashboard.create_new")}</button>
    </div>

    ${
      invitations.length === 0
        ? html`
      <div class="empty-state">
        <h3>${t("dashboard.no_invitations_title")}</h3>
        <p>${t("dashboard.no_invitations_desc")}</p>
        <button class="btn-primary" onclick="openCreateModal()">${t("dashboard.create_new")}</button>
      </div>
    `
        : html`
      <div class="card-grid">
        ${invitations.map((inv) => {
          const badgeClass =
            inv.status === "active"
              ? "badge-active"
              : inv.status === "draft"
              ? "badge-draft"
              : "badge-expired";

          return html`
            <div class="card">
              <div>
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <span class="badge ${badgeClass}">${inv.status}</span>
                  <span style="font-size: 12px; color: var(--color-graphite);">${inv.plan.toUpperCase()}</span>
                </div>
                <h2 class="inv-title">${inv.title}</h2>
                <p class="inv-slug">https://${inv.slug}.momently.web.id</p>
                <div class="inv-meta">
                  <p>${t("dashboard.col_theme")}: ${inv.template_name || "Elegan Royal"}</p>
                  ${
                    inv.status === "active" && inv.remaining_days !== undefined
                      ? html`<p>${t("dashboard.days_remaining", { days: inv.remaining_days })}</p>`
                      : ""
                  }
                </div>
              </div>
              <div class="actions">
                <a href="/dashboard/invitations/${inv.id}/preview" target="_blank" class="btn-sm">${t("dashboard.btn_open")}</a>
                <a href="/dashboard/invitations/${inv.id}/rsvps" class="btn-sm">${t("dashboard.btn_rsvp")}</a>
                ${
                  inv.plan === "free"
                    ? html`<button class="btn-sm" style="background: #fef08a; border-color: #ca8a04; color: #854d0e; font-weight: 600;" onclick="instantUpgrade('${inv.id}')">★ ${t("dashboard.btn_upgrade")}</button>`
                    : ""
                }
                ${
                  inv.status === "expired"
                    ? html`<button class="btn-sm fill" onclick="renewInvitation('${inv.id}')">${t("dashboard.btn_renew")}</button>`
                    : inv.status === "draft"
                    ? html`<button class="btn-sm fill" onclick="publishInvitation('${inv.id}')">Publish</button>`
                    : html`<button class="btn-sm" onclick="unpublishInvitation('${inv.id}')">Draft</button>`
                }
                <button class="btn-sm danger" onclick="deleteInvitation('${inv.id}')">${t("dashboard.btn_delete")}</button>
              </div>
            </div>
          `;
        })}
      </div>
    `
    }
  </main>

  <!-- Modal Buat Undangan -->
  <div id="createModal" class="modal">
    <div class="modal-content">
      <h2 style="font-family: var(--font-serif); margin-bottom: 20px;">${t("dashboard.modal_create_title")}</h2>
      <form id="createForm" onsubmit="handleCreateInvitation(event)">
        <div class="form-group">
          <label>${t("dashboard.form_title")}</label>
          <input type="text" id="titleInput" required placeholder="${t("dashboard.form_title_placeholder")}" />
        </div>
        <div class="form-group">
          <label>${t("dashboard.form_template")}</label>
          <select id="templateSelect" required>
            ${templates.map(
              (t) => html`<option value="${t.id}">${t.name} (${t.description || ""})</option>`
            )}
          </select>
        </div>
        <div class="form-group">
          <label>${t("dashboard.form_slug")}</label>
          <div style="display: flex; gap: 8px;">
            <input type="text" id="slugInput" required placeholder="example-event" oninput="checkSlugAvailability()" />
          </div>
          <span id="slugStatus" style="font-size: 12px; margin-top: 4px; display: block;"></span>
        </div>
        <div class="form-group">
          <label>${lang === 'id' ? 'Tanggal Acara (Opsional)' : 'Event Date (Optional)'}</label>
          <input type="date" id="dateInput" />
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-sm" onclick="closeCreateModal()">${t("common.cancel")}</button>
          <button type="submit" class="btn-primary" style="padding: 8px 20px;">${t("dashboard.btn_submit_create")}</button>
        </div>
      </form>
    </div>
  </div>

  <script>
    function openCreateModal() {
      document.getElementById('createModal').style.display = 'flex';
    }
    function closeCreateModal() {
      document.getElementById('createModal').style.display = 'none';
    }

    let slugTimeout = null;
    function checkSlugAvailability() {
      clearTimeout(slugTimeout);
      const slug = document.getElementById('slugInput').value.trim();
      const statusEl = document.getElementById('slugStatus');
      if (slug.length < 3) {
        statusEl.textContent = 'Minimal 3 karakter';
        statusEl.style.color = '#dc2626';
        return;
      }
      slugTimeout = setTimeout(async () => {
        try {
          const res = await fetch('/api/invitations/check-slug?slug=' + encodeURIComponent(slug));
          const data = await res.json();
          if (data.available) {
            statusEl.textContent = '✓ Slug tersedia: ' + slug + '.momently.web.id';
            statusEl.style.color = '#166534';
          } else {
            statusEl.textContent = '✗ ' + (data.error || 'Slug tidak tersedia');
            statusEl.style.color = '#dc2626';
          }
        } catch (e) {
          console.error(e);
        }
      }, 300);
    }

    async function handleCreateInvitation(e) {
      e.preventDefault();
      const title = document.getElementById('titleInput').value.trim();
      const template_id = document.getElementById('templateSelect').value;
      const slug = document.getElementById('slugInput').value.trim();
      const event_date = document.getElementById('dateInput').value;

      try {
        const res = await fetch('/api/invitations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, template_id, slug, event_date })
        });
        const data = await res.json();
        if (data.success) {
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal membuat undangan.');
        }
      } catch (err) {
        alert('Terjadi kesalahan jaringan.');
      }
    }

    async function instantUpgrade(id) {
      if (!confirm('Tingkatkan paket undangan ini ke Paid? Semua fitur premium (musik latar, amplop digital, export CSV, kuota foto 20) akan langsung aktif.')) return;
      try {
        const res = await fetch('/api/invitations/' + id + '/instant-upgrade', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          alert('Selamat! Undangan berhasil diupgrade ke paket Paid.');
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal melakukan upgrade.');
        }
      } catch (e) {
        alert('Terjadi kesalahan jaringan.');
      }
    }

    async function renewInvitation(id) {
      if (!confirm('Perpanjang masa aktif undangan ini selama 1 tahun (Paket Paid)?')) return;
      try {
        const res = await fetch('/api/invitations/' + id + '/renew', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          alert('Undangan berhasil diperpanjang!');
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal memperpanjang undangan.');
        }
      } catch (e) {
        alert('Terjadi kesalahan jaringan.');
      }
    }

    async function publishInvitation(id) {
      if (!confirm('Publikasikan undangan ini sekarang?')) return;
      try {
        const res = await fetch('/api/invitations/' + id + '/publish', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal mempublikasikan undangan.');
        }
      } catch (e) {
        alert('Terjadi kesalahan.');
      }
    }

    async function unpublishInvitation(id) {
      if (!confirm('Tarik kembali undangan ini ke draft?')) return;
      try {
        const res = await fetch('/api/invitations/' + id + '/unpublish', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal mengubah status.');
        }
      } catch (e) {
        alert('Terjadi kesalahan.');
      }
    }

    async function deleteInvitation(id) {
      if (!confirm('Apakah Anda yakin ingin menghapus undangan ini?')) return;
      try {
        const res = await fetch('/api/invitations/' + id, { method: 'DELETE' });
        const data = await res.json();
        if (data.success) {
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal menghapus.');
        }
      } catch (e) {
        alert('Terjadi kesalahan.');
      }
    }
  </script>
</body>
</html>`;
}
