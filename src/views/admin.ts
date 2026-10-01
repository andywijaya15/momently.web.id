import { html } from "hono/html";
import type { User, Template, Invitation, Transaction } from "../db/types";
import type { Language, TranslateFn } from "../types";

export interface AdminDashboardData {
  user: User;
  templates: Template[];
  users: (User & { invitation_count: number })[];
  invitations: (Invitation & { user_email: string; template_name: string })[];
  transactions: (Transaction & { user_email: string; invitation_title: string })[];
  settings: Record<string, string>;
}

export function renderAdminDashboard(
  data: AdminDashboardData,
  lang: Language = "en",
  t: TranslateFn = (k) => k
) {
  const { user, templates, users, invitations, transactions, settings } = data;

  return html`<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${lang === 'id' ? 'Panel Admin & CMS' : 'Admin & CMS Panel'} — ${t("common.brand")}</title>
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
    .brand-group {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand {
      font-family: var(--font-serif);
      font-size: 22px;
      font-weight: 600;
      text-decoration: none;
      color: var(--color-ink);
    }
    .badge-admin {
      background: var(--color-ink);
      color: var(--color-paper);
      font-size: 11px;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 4px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .user-actions {
      display: flex;
      align-items: center;
      gap: 16px;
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
    .btn-logout {
      font-size: 13px;
      background: transparent;
      border: none;
      color: #b91c1c;
      cursor: pointer;
      font-weight: 500;
    }
    main {
      flex: 1;
      max-width: 1280px;
      width: 100%;
      margin: 0 auto;
      padding: 32px 24px;
    }
    .tabs-nav {
      display: flex;
      gap: 8px;
      border-bottom: 1px solid var(--color-vellum);
      margin-bottom: 28px;
      overflow-x: auto;
    }
    .tab-btn {
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      padding: 10px 18px;
      font-family: var(--font-sans);
      font-size: 14px;
      font-weight: 500;
      color: var(--color-graphite);
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
    }
    .tab-btn.active {
      color: var(--color-ink);
      border-bottom-color: var(--color-ink);
      font-weight: 600;
    }
    .tab-panel {
      display: none;
    }
    .tab-panel.active {
      display: block;
    }
    .panel-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
    }
    .panel-header h2 {
      font-family: var(--font-serif);
      font-size: 24px;
      font-weight: 500;
    }
    .btn-primary {
      background: var(--color-ink);
      color: var(--color-paper);
      border: none;
      padding: 9px 20px;
      border-radius: var(--radius-buttons);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      text-decoration: none;
      display: inline-block;
    }
    .btn-primary:hover {
      opacity: 0.9;
    }
    .table-card {
      background: var(--color-paper);
      border-radius: var(--radius-cards);
      border: 1px solid var(--color-vellum);
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13.5px;
      text-align: left;
    }
    th {
      background: var(--color-bone);
      padding: 12px 16px;
      font-weight: 600;
      color: var(--color-graphite);
      border-bottom: 1px solid var(--color-vellum);
    }
    td {
      padding: 14px 16px;
      border-bottom: 1px solid var(--color-vellum);
    }
    tr:last-child td {
      border-bottom: none;
    }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
    }
    .badge-active { background: #dcfce7; color: #15803d; }
    .badge-inactive { background: #fee2e2; color: #b91c1c; }
    .badge-premium { background: #fef08a; color: #854d0e; }
    .badge-free { background: #e5e7eb; color: #374151; }
    .badge-suspended { background: #fee2e2; color: #991b1b; }
    .actions-cell {
      display: flex;
      gap: 6px;
      align-items: center;
      flex-wrap: wrap;
    }
    .btn-action {
      background: var(--color-bone);
      border: 1px solid var(--color-vellum);
      border-radius: 4px;
      padding: 4px 10px;
      font-size: 12px;
      cursor: pointer;
      color: var(--color-ink);
      text-decoration: none;
    }
    .btn-action:hover {
      background: var(--color-chalk);
    }
    .btn-action.danger {
      color: #b91c1c;
    }
    /* Modal Styles */
    .modal {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.45);
      align-items: center;
      justify-content: center;
      padding: 20px;
      z-index: 1000;
      overflow-y: auto;
    }
    .modal-content {
      background: var(--color-bone);
      border-radius: var(--radius-cards);
      padding: 32px;
      max-width: 650px;
      width: 100%;
      border: 1px solid var(--color-vellum);
      max-height: 90vh;
      overflow-y: auto;
    }
    .form-group {
      margin-bottom: 16px;
    }
    .form-group label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 6px;
    }
    .form-group input, .form-group select, .form-group textarea {
      width: 100%;
      padding: 10px 14px;
      border-radius: 6px;
      border: 1px solid var(--color-vellum);
      background: var(--color-paper);
      font-family: inherit;
      font-size: 13.5px;
    }
    .form-group textarea {
      min-height: 120px;
      font-family: monospace;
      font-size: 12px;
    }
    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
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
    <div class="brand-group">
      <a href="/" class="brand">${t("common.brand")}</a>
      <span class="badge-admin">Admin CMS</span>
    </div>
    <div class="user-actions" style="display: flex; align-items: center; gap: 14px;">
      <div class="lang-switch">
        <a href="?lang=en" class="${lang === 'en' ? 'active-lang' : ''}">EN</a>
        <span>|</span>
        <a href="?lang=id" class="${lang === 'id' ? 'active-lang' : ''}">ID</a>
      </div>
      <a href="/dashboard" class="btn-nav">${t("nav.dashboard")}</a>
      <span>Admin: <strong>${user.name}</strong></span>
      <form action="/auth/logout" method="POST" style="display:inline;">
        <button type="submit" class="btn-logout">${t("nav.logout")}</button>
      </form>
    </div>
  </header>

  <main>
    <nav class="tabs-nav">
      <button class="tab-btn active" onclick="switchTab('tab-templates')">${lang === 'id' ? 'Template Desain' : 'Design Templates'} (${templates.length})</button>
      <button class="tab-btn" onclick="switchTab('tab-users')">${lang === 'id' ? 'Pengguna' : 'Users'} (${users.length})</button>
      <button class="tab-btn" onclick="switchTab('tab-invitations')">${lang === 'id' ? 'Undangan' : 'Invitations'} (${invitations.length})</button>
      <button class="tab-btn" onclick="switchTab('tab-transactions')">${lang === 'id' ? 'Transaksi' : 'Transactions'} (${transactions.length})</button>
      <button class="tab-btn" onclick="switchTab('tab-settings')">${lang === 'id' ? 'Pengaturan Platform' : 'Settings'}</button>
    </nav>

    <!-- 1. TAB TEMPLATES -->
    <section id="tab-templates" class="tab-panel active">
      <div class="panel-header">
        <h2>Kelola Template Undangan</h2>
        <button class="btn-primary" onclick="openCreateTemplateModal()">+ Tambah Template Baru</button>
      </div>

      <div class="table-card">
        <table>
          <thead>
            <tr>
              <th>ID & Nama</th>
              <th>Kategori</th>
              <th>Versi</th>
              <th>Status</th>
              <th>Tier</th>
              <th>Urutan</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${templates.map((tpl) => html`
              <tr>
                <td>
                  <strong>${tpl.name}</strong><br>
                  <small style="color: var(--color-graphite); font-family: monospace;">${tpl.id}</small>
                </td>
                <td>${tpl.event_type}</td>
                <td>v${tpl.version}</td>
                <td>
                  <span class="badge ${tpl.is_active ? 'badge-active' : 'badge-inactive'}">
                    ${tpl.is_active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </td>
                <td>
                  <span class="badge ${tpl.is_premium ? 'badge-premium' : 'badge-free'}">
                    ${tpl.is_premium ? 'Premium' : 'Free'}
                  </span>
                </td>
                <td>${tpl.sort_order}</td>
                <td>
                  <div class="actions-cell">
                    <button class="btn-action" onclick="openEditTemplateModal('${tpl.id}')">Edit</button>
                    <button class="btn-action" onclick="duplicateTemplate('${tpl.id}')">Duplikat</button>
                    <button class="btn-action" onclick="openUploadAssetModal('${tpl.id}')">Upload Aset</button>
                    <button class="btn-action danger" onclick="deleteTemplate('${tpl.id}', '${tpl.name}')">Hapus</button>
                  </div>
                </td>
              </tr>
            `)}
          </tbody>
        </table>
      </div>
    </section>

    <!-- 2. TAB USERS -->
    <section id="tab-users" class="tab-panel">
      <div class="panel-header">
        <h2>Daftar Pengguna Terdaftar</h2>
      </div>
      <div class="table-card">
        <table>
          <thead>
            <tr>
              <th>Nama & Email</th>
              <th>Role</th>
              <th>Email Terverifikasi</th>
              <th>Undangan</th>
              <th>Terdaftar</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${users.map((u) => html`
              <tr>
                <td>
                  <strong>${u.name}</strong><br>
                  <small style="color: var(--color-graphite);">${u.email}</small>
                </td>
                <td>
                  <span class="badge ${u.role === 'admin' ? 'badge-premium' : 'badge-free'}">${u.role}</span>
                </td>
                <td>${u.email_verified_at ? '✓ Ya' : 'Belum'}</td>
                <td>${u.invitation_count}</td>
                <td style="color: var(--color-graphite); font-size: 12.5px;">${new Date(u.created_at).toLocaleDateString('id-ID')}</td>
                <td>
                  ${u.id !== user.id ? html`
                    <button class="btn-action" onclick="toggleUserRole('${u.id}', '${u.role === 'admin' ? 'user' : 'admin'}')">
                      ${u.role === 'admin' ? 'Jadikan User' : 'Jadikan Admin'}
                    </button>
                  ` : html`<small style="color: var(--color-graphite);">Akun Anda</small>`}
                </td>
              </tr>
            `)}
          </tbody>
        </table>
      </div>
    </section>

    <!-- 3. TAB INVITATIONS -->
    <section id="tab-invitations" class="tab-panel">
      <div class="panel-header">
        <h2>Moderasi Undangan</h2>
      </div>
      <div class="table-card">
        <table>
          <thead>
            <tr>
              <th>Judul & Subdomain</th>
              <th>Pemilik (Email)</th>
              <th>Template</th>
              <th>Paket</th>
              <th>Status</th>
              <th>Kedaluwarsa</th>
              <th>Aksi Moderasi</th>
            </tr>
          </thead>
          <tbody>
            ${invitations.map((inv) => html`
              <tr>
                <td>
                  <strong>${inv.title}</strong><br>
                  <a href="https://${inv.slug}.momently.web.id" target="_blank" style="color: var(--color-graphite); text-decoration: underline; font-size: 12px;">${inv.slug}.momently.web.id</a>
                </td>
                <td>${inv.user_email}</td>
                <td>${inv.template_name || '-'}</td>
                <td><span class="badge ${inv.plan === 'paid' ? 'badge-premium' : 'badge-free'}">${inv.plan}</span></td>
                <td>
                  <span class="badge ${inv.status === 'active' ? 'badge-active' : inv.status === 'suspended' ? 'badge-suspended' : 'badge-inactive'}">
                    ${inv.status}
                  </span>
                </td>
                <td style="font-size: 12px; color: var(--color-graphite);">${inv.expires_at ? new Date(inv.expires_at).toLocaleDateString('id-ID') : '-'}</td>
                <td>
                  ${inv.status === 'suspended' ? html`
                    <button class="btn-action" onclick="updateInvitationStatus('${inv.id}', 'active')">Aktifkan Kembali</button>
                  ` : html`
                    <button class="btn-action danger" onclick="updateInvitationStatus('${inv.id}', 'suspended')">Suspend Undangan</button>
                  `}
                </td>
              </tr>
            `)}
          </tbody>
        </table>
      </div>
    </section>

    <!-- 4. TAB TRANSACTIONS -->
    <section id="tab-transactions" class="tab-panel">
      <div class="panel-header">
        <h2>Transaksi Pembayaran Platform</h2>
      </div>
      <div class="table-card">
        <table>
          <thead>
            <tr>
              <th>ID & Provider</th>
              <th>User</th>
              <th>Undangan</th>
              <th>Jenis</th>
              <th>Nominal</th>
              <th>Status</th>
              <th>Tanggal</th>
            </tr>
          </thead>
          <tbody>
            ${transactions.map((tx) => html`
              <tr>
                <td>
                  <span style="font-family: monospace; font-size: 11.5px;">${tx.id.substring(0, 8)}...</span><br>
                  <small style="color: var(--color-graphite);">${tx.provider}</small>
                </td>
                <td>${tx.user_email}</td>
                <td>${tx.invitation_title}</td>
                <td>${tx.type === 'upgrade' ? 'Upgrade Paid' : 'Perpanjangan'}</td>
                <td>Rp ${tx.amount.toLocaleString('id-ID')}</td>
                <td><span class="badge ${tx.status === 'success' ? 'badge-active' : tx.status === 'pending' ? 'badge-premium' : 'badge-inactive'}">${tx.status}</span></td>
                <td style="color: var(--color-graphite); font-size: 12px;">${new Date(tx.created_at).toLocaleDateString('id-ID')}</td>
              </tr>
            `)}
          </tbody>
        </table>
      </div>
    </section>

    <!-- 5. TAB SETTINGS -->
    <section id="tab-settings" class="tab-panel">
      <div class="panel-header">
        <h2>Pengaturan Platform (Settings)</h2>
      </div>
      <div class="table-card" style="padding: 24px;">
        <form id="settings-form" onsubmit="saveSettings(event)">
          <div class="form-group">
            <label>Pengaturan Harga (pricing JSON)</label>
            <textarea id="setting-pricing" required>${settings.pricing || ''}</textarea>
          </div>
          <div class="form-group">
            <label>Batas Paket Free & Paid (limits JSON)</label>
            <textarea id="setting-limits" required>${settings.limits || ''}</textarea>
          </div>
          <div class="form-group">
            <label>Reserved Slugs (JSON Array)</label>
            <textarea id="setting-reserved_slugs" required>${settings.reserved_slugs || ''}</textarea>
          </div>
          <div class="form-group">
            <label>Kata Terlarang / Banned Words (JSON Array)</label>
            <textarea id="setting-banned_words" required>${settings.banned_words || ''}</textarea>
          </div>
          <button type="submit" class="btn-primary">Simpan Pengaturan</button>
        </form>
      </div>
    </section>
  </main>

  <!-- Modal Template Create / Edit -->
  <div id="templateModal" class="modal">
    <div class="modal-content">
      <h2 id="modalTemplateTitle" style="font-family: var(--font-serif); margin-bottom: 20px;">Tambah Template Baru</h2>
      <form id="templateForm" onsubmit="handleSaveTemplate(event)">
        <input type="hidden" id="tplId" />
        
        <div class="form-row">
          <div class="form-group">
            <label>Nama Template</label>
            <input type="text" id="tplName" required placeholder="cth. Elegan Royal" />
          </div>
          <div class="form-group">
            <label>Kategori Acara</label>
            <select id="tplEventType" required>
              <option value="nikah">Pernikahan (nikah)</option>
              <option value="ultah">Ulang Tahun (ultah)</option>
              <option value="khitanan">Khitanan</option>
              <option value="lainnya">Lainnya</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label>Deskripsi Singkat</label>
          <input type="text" id="tplDesc" placeholder="Deskripsi tema dan gaya template" />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Base Layout</label>
            <input type="text" id="tplLayout" value="single_page_scroll" required />
          </div>
          <div class="form-group">
            <label>Urutan Tampil (Sort Order)</label>
            <input type="number" id="tplSortOrder" value="0" required />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Paket (Tier)</label>
            <select id="tplIsPremium">
              <option value="0">Tersedia untuk Free & Paid</option>
              <option value="1">Eksklusif Paid (Premium)</option>
            </select>
          </div>
          <div class="form-group">
            <label>Status Aktif</label>
            <select id="tplIsActive">
              <option value="1">Aktif (Dapat Dipilih User)</option>
              <option value="0">Nonaktif</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label>Config JSON (Palet, Font, Animasi, Sections)</label>
          <textarea id="tplConfigJson" required rows="10" placeholder="JSON konfigurasi"></textarea>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn-action" onclick="closeTemplateModal()">Batal</button>
          <button type="submit" class="btn-primary">Simpan Template</button>
        </div>
      </form>
    </div>
  </div>

  <!-- Modal Upload Asset R2 -->
  <div id="assetModal" class="modal">
    <div class="modal-content" style="max-width: 450px;">
      <h2 style="font-family: var(--font-serif); margin-bottom: 16px;">Upload Thumbnail / Aset R2</h2>
      <p style="font-size: 13px; color: var(--color-graphite); margin-bottom: 20px;">Aset akan disimpan di bucket R2 di bawah <code>templates/{id}/...</code></p>
      <form id="assetForm" onsubmit="handleUploadAsset(event)">
        <input type="hidden" id="assetTplId" />
        <div class="form-group">
          <label>Pilih File Gambar (WebP, JPG, PNG)</label>
          <input type="file" id="assetFile" accept="image/*" required />
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-action" onclick="closeAssetModal()">Batal</button>
          <button type="submit" class="btn-primary">Unggah ke R2</button>
        </div>
      </form>
    </div>
  </div>

  <script>
    const templatesData = ${JSON.stringify(templates)};

    function switchTab(tabId) {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      
      const targetBtn = Array.from(document.querySelectorAll('.tab-btn')).find(b => b.getAttribute('onclick').includes(tabId));
      if (targetBtn) targetBtn.classList.add('active');
      const targetPanel = document.getElementById(tabId);
      if (targetPanel) targetPanel.classList.add('active');
    }

    function openCreateTemplateModal() {
      document.getElementById('modalTemplateTitle').textContent = 'Tambah Template Baru';
      document.getElementById('tplId').value = '';
      document.getElementById('tplName').value = '';
      document.getElementById('tplDesc').value = '';
      document.getElementById('tplEventType').value = 'nikah';
      document.getElementById('tplLayout').value = 'single_page_scroll';
      document.getElementById('tplSortOrder').value = '0';
      document.getElementById('tplIsPremium').value = '0';
      document.getElementById('tplIsActive').value = '1';
      document.getElementById('tplConfigJson').value = JSON.stringify({
        theme: "modern",
        palette: {
          primary: "#1a1a1a",
          secondary: "#4a4a4a",
          background: "#faf8f5",
          surface: "#ffffff",
          text: "#1a1a1a",
          muted: "#737373",
          accent: "#d4af37"
        },
        fonts: {
          heading: "Playfair Display, serif",
          body: "Plus Jakarta Sans, sans-serif"
        },
        sections: [
          { id: "cover", enabled: true, title: "Buka Undangan" },
          { id: "couple", enabled: true, title: "Mempelai" },
          { id: "event", enabled: true, title: "Waktu & Tempat" },
          { id: "countdown", enabled: true, title: "Hitung Mundur" },
          { id: "gallery", enabled: true, title: "Galeri Foto" },
          { id: "rsvp", enabled: true, title: "Konfirmasi Kehadiran" },
          { id: "gift", enabled: true, title: "Amplop Digital" }
        ],
        animation: "fade-up"
      }, null, 2);

      document.getElementById('templateModal').style.display = 'flex';
    }

    function openEditTemplateModal(id) {
      const tpl = templatesData.find(t => t.id === id);
      if (!tpl) return;

      document.getElementById('modalTemplateTitle').textContent = 'Edit Template (' + tpl.name + ')';
      document.getElementById('tplId').value = tpl.id;
      document.getElementById('tplName').value = tpl.name;
      document.getElementById('tplDesc').value = tpl.description || '';
      document.getElementById('tplEventType').value = tpl.event_type;
      document.getElementById('tplLayout').value = tpl.base_layout;
      document.getElementById('tplSortOrder').value = tpl.sort_order;
      document.getElementById('tplIsPremium').value = String(tpl.is_premium);
      document.getElementById('tplIsActive').value = String(tpl.is_active);
      try {
        document.getElementById('tplConfigJson').value = JSON.stringify(JSON.parse(tpl.config_json), null, 2);
      } catch {
        document.getElementById('tplConfigJson').value = tpl.config_json;
      }

      document.getElementById('templateModal').style.display = 'flex';
    }

    function closeTemplateModal() {
      document.getElementById('templateModal').style.display = 'none';
    }

    async function handleSaveTemplate(e) {
      e.preventDefault();
      const id = document.getElementById('tplId').value;
      const payload = {
        name: document.getElementById('tplName').value.trim(),
        description: document.getElementById('tplDesc').value.trim(),
        event_type: document.getElementById('tplEventType').value,
        base_layout: document.getElementById('tplLayout').value.trim(),
        sort_order: parseInt(document.getElementById('tplSortOrder').value, 10),
        is_premium: parseInt(document.getElementById('tplIsPremium').value, 10),
        is_active: parseInt(document.getElementById('tplIsActive').value, 10),
        config_json: document.getElementById('tplConfigJson').value.trim(),
      };

      try {
        JSON.parse(payload.config_json);
      } catch (err) {
        alert('Config JSON tidak valid: ' + err.message);
        return;
      }

      const method = id ? 'PUT' : 'POST';
      const endpoint = id ? '/admin/api/templates/' + id : '/admin/api/templates';

      try {
        const res = await fetch(endpoint, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
          alert('Template berhasil disimpan.');
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal menyimpan template.');
        }
      } catch {
        alert('Terjadi kesalahan.');
      }
    }

    async function duplicateTemplate(id) {
      if (!confirm('Duplikat template ini?')) return;
      try {
        const res = await fetch('/admin/api/templates/' + id + '/duplicate', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          alert('Template berhasil diduplikat.');
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal menduplikat template.');
        }
      } catch {
        alert('Terjadi kesalahan.');
      }
    }

    async function deleteTemplate(id, name) {
      if (!confirm('Apakah Anda yakin ingin menghapus/menonaktifkan template "' + name + '"?')) return;
      try {
        const res = await fetch('/admin/api/templates/' + id, { method: 'DELETE' });
        const data = await res.json();
        if (data.success) {
          alert(data.message || 'Template berhasil diproses.');
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal menghapus template.');
        }
      } catch {
        alert('Terjadi kesalahan.');
      }
    }

    function openUploadAssetModal(id) {
      document.getElementById('assetTplId').value = id;
      document.getElementById('assetFile').value = '';
      document.getElementById('assetModal').style.display = 'flex';
    }

    function closeAssetModal() {
      document.getElementById('assetModal').style.display = 'none';
    }

    async function handleUploadAsset(e) {
      e.preventDefault();
      const id = document.getElementById('assetTplId').value;
      const fileInput = document.getElementById('assetFile');
      if (!fileInput.files[0]) return;

      const formData = new FormData();
      formData.append('file', fileInput.files[0]);

      try {
        const res = await fetch('/admin/api/templates/' + id + '/assets', {
          method: 'POST',
          body: formData
        });
        const data = await res.json();
        if (data.success) {
          alert('Aset berhasil diunggah: ' + data.data?.url);
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal mengunggah aset.');
        }
      } catch {
        alert('Terjadi kesalahan.');
      }
    }

    async function toggleUserRole(userId, newRole) {
      if (!confirm('Ubah role pengguna menjadi ' + newRole + '?')) return;
      try {
        const res = await fetch('/admin/api/users/' + userId + '/role', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: newRole })
        });
        const data = await res.json();
        if (data.success) {
          alert('Role pengguna berhasil diperbarui.');
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal mengubah role.');
        }
      } catch {
        alert('Terjadi kesalahan.');
      }
    }

    async function updateInvitationStatus(invId, newStatus) {
      const promptMsg = newStatus === 'suspended' ? 'Suspend undangan ini sehingga tidak bisa diakses publik?' : 'Aktifkan kembali undangan ini?';
      if (!confirm(promptMsg)) return;
      try {
        const res = await fetch('/admin/api/invitations/' + invId + '/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: newStatus })
        });
        const data = await res.json();
        if (data.success) {
          alert('Status undangan berhasil diperbarui.');
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal memperbarui status.');
        }
      } catch {
        alert('Terjadi kesalahan.');
      }
    }

    async function saveSettings(e) {
      e.preventDefault();
      const settingsPayload = {
        pricing: document.getElementById('setting-pricing').value.trim(),
        limits: document.getElementById('setting-limits').value.trim(),
        reserved_slugs: document.getElementById('setting-reserved_slugs').value.trim(),
        banned_words: document.getElementById('setting-banned_words').value.trim(),
      };

      try {
        JSON.parse(settingsPayload.pricing);
        JSON.parse(settingsPayload.limits);
        JSON.parse(settingsPayload.reserved_slugs);
        JSON.parse(settingsPayload.banned_words);
      } catch (err) {
        alert('Format JSON tidak valid: ' + err.message);
        return;
      }

      try {
        const res = await fetch('/admin/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(settingsPayload)
        });
        const data = await res.json();
        if (data.success) {
          alert('Pengaturan platform berhasil disimpan.');
          window.location.reload();
        } else {
          alert(data.error?.message || 'Gagal menyimpan pengaturan.');
        }
      } catch {
        alert('Terjadi kesalahan.');
      }
    }
  </script>
</body>
</html>`;
}
