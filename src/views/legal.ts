import { html } from "hono/html";

export function renderTermsPage(lang = "en", t: (k: string) => string = (k) => k) {
  return html`<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${t("common.terms")} — ${t("common.brand")}</title>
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
      --radius-cards: 9px;
      --radius-buttons: 28.8px;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--color-putty);
      color: var(--color-ink);
      font-family: var(--font-sans);
      line-height: 1.7;
      padding: 40px 20px;
    }
    .container {
      max-width: 800px;
      margin: 0 auto;
      background: var(--color-bone);
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-cards);
      padding: 48px;
    }
    .header {
      border-bottom: 1px solid var(--color-vellum);
      padding-bottom: 24px;
      margin-bottom: 32px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .brand {
      font-family: var(--font-serif);
      font-size: 26px;
      font-weight: 600;
      text-decoration: none;
      color: var(--color-ink);
    }
    .btn-back {
      font-size: 13px;
      color: var(--color-ink);
      text-decoration: none;
      padding: 6px 14px;
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-buttons);
      background: var(--color-paper);
    }
    h1 {
      font-family: var(--font-serif);
      font-size: 32px;
      margin-bottom: 8px;
    }
    .meta {
      font-size: 13px;
      color: var(--color-graphite);
      margin-bottom: 32px;
    }
    h2 {
      font-family: var(--font-serif);
      font-size: 20px;
      margin-top: 28px;
      margin-bottom: 12px;
    }
    p, ul {
      color: #262626;
      font-size: 14.5px;
      margin-bottom: 16px;
    }
    ul {
      padding-left: 24px;
    }
    li {
      margin-bottom: 6px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <a href="/" class="brand">${t("common.brand")}</a>
      <div style="display: flex; align-items: center; gap: 14px;">
        <div style="font-size: 13px;">
          <a href="?lang=en" style="text-decoration:none; color:inherit; font-weight:${lang === 'en' ? 'bold' : 'normal'};">EN</a> | 
          <a href="?lang=id" style="text-decoration:none; color:inherit; font-weight:${lang === 'id' ? 'bold' : 'normal'};">ID</a>
        </div>
        <a href="/" class="btn-back">← ${t("common.back_home")}</a>
      </div>
    </div>

    <h1>${t("common.terms")}</h1>
    <div class="meta">Terakhir diperbarui: 30 September 2026</div>

    <h2>1. Ketentuan Umum</h2>
    <p>Selamat datang di <strong>Momently</strong> (momently.web.id). Dengan mendaftar akun atau menggunakan layanan kami, Anda menyetujui untuk terikat dengan Syarat dan Ketentuan ini. Layanan Momently ditujukan untuk pembuatan dan penyebaran undangan digital pernikahan serta acara perayaan resmi lainnya.</p>

    <h2>2. Penggunaan Subdomain & Konten</h2>
    <ul>
      <li>Pengguna berhak memilih subdomain unik (misalnya: <code>nama.momently.web.id</code>) selama tersedia dan tidak melanggar ketentuan.</li>
      <li>Subdomain yang dicadangkan (reserved) atau mengandung kata-kata yang melanggar hukum, perjudian, pornografi, penipuan, atau sara akan diblokir dan dihapus oleh sistem.</li>
      <li>Perubahan nama subdomain pada undangan yang telah dipublikasikan dibatasi maksimal 1 (satu) kali.</li>
    </ul>

    <h2>3. Paket Layanan dan Masa Aktif</h2>
    <ul>
      <li><strong>Paket Free (Gratis):</strong> Masa aktif selama 14 hari sejak publikasi pertama, dengan batasan maksimal 1 undangan aktif per akun. Fitur musik latar, amplop digital, dan ekspor CSV tamu hanya tersedia pada paket berbayar.</li>
      <li><strong>Paket Paid (Berbayar):</strong> Masa aktif selama 365 hari (1 tahun) tanpa watermark, dengan kuota hingga 20 foto galeri dan konfirmasi RSVP tanpa batas.</li>
      <li><strong>Pelepasan Slug:</strong> Subdomain undangan paket gratis yang telah kedaluwarsa lebih dari 30 hari dapat dilepas dan dialokasikan kembali kepada pengguna lain.</li>
    </ul>

    <h2>4. Pembayaran & Kebijakan Pembatalan</h2>
    <p>Semua transaksi upgrade dan perpanjangan diproses melalui gateway pembayaran resmi. Pembayaran yang telah berhasil diverifikasi bersifat final dan tidak dapat dikembalikan (non-refundable), kecuali terjadi kegagalan sistem yang mengakibatkan fitur tidak teraktivasi.</p>

    <h2>5. Penghentian Akun (Suspensi)</h2>
    <p>Momently berhak menangguhkan (suspend) atau menghapus undangan maupun akun yang terbukti melanggar norma hukum, melakukan penyalahgunaan sistem, atau mengunggah konten tanpa hak cipta yang sah.</p>
  </div>
</body>
</html>`;
}

export function renderPrivacyPage(lang = "en", t: (k: string) => string = (k) => k) {
  return html`<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${t("common.privacy")} — ${t("common.brand")}</title>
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
      --radius-cards: 9px;
      --radius-buttons: 28.8px;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--color-putty);
      color: var(--color-ink);
      font-family: var(--font-sans);
      line-height: 1.7;
      padding: 40px 20px;
    }
    .container {
      max-width: 800px;
      margin: 0 auto;
      background: var(--color-bone);
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-cards);
      padding: 48px;
    }
    .header {
      border-bottom: 1px solid var(--color-vellum);
      padding-bottom: 24px;
      margin-bottom: 32px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .brand {
      font-family: var(--font-serif);
      font-size: 26px;
      font-weight: 600;
      text-decoration: none;
      color: var(--color-ink);
    }
    .btn-back {
      font-size: 13px;
      color: var(--color-ink);
      text-decoration: none;
      padding: 6px 14px;
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-buttons);
      background: var(--color-paper);
    }
    h1 {
      font-family: var(--font-serif);
      font-size: 32px;
      margin-bottom: 8px;
    }
    .meta {
      font-size: 13px;
      color: var(--color-graphite);
      margin-bottom: 32px;
    }
    h2 {
      font-family: var(--font-serif);
      font-size: 20px;
      margin-top: 28px;
      margin-bottom: 12px;
    }
    p, ul {
      color: #262626;
      font-size: 14.5px;
      margin-bottom: 16px;
    }
    ul {
      padding-left: 24px;
    }
    li {
      margin-bottom: 6px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <a href="/" class="brand">${t("common.brand")}</a>
      <div style="display: flex; align-items: center; gap: 14px;">
        <div style="font-size: 13px;">
          <a href="?lang=en" style="text-decoration:none; color:inherit; font-weight:${lang === 'en' ? 'bold' : 'normal'};">EN</a> | 
          <a href="?lang=id" style="text-decoration:none; color:inherit; font-weight:${lang === 'id' ? 'bold' : 'normal'};">ID</a>
        </div>
        <a href="/" class="btn-back">← ${t("common.back_home")}</a>
      </div>
    </div>

    <h1>${t("common.privacy")}</h1>
    <div class="meta">Terakhir diperbarui: 30 September 2026</div>

    <h2>1. Informasi yang Kami Kumpulkan</h2>
    <p>Momently mengumpulkan informasi yang Anda berikan saat membuat akun, menyusun undangan, atau mengisi buku tamu/RSVP:</p>
    <ul>
      <li><strong>Informasi Akun:</strong> Nama lengkap, alamat email, dan kata sandi yang dienkripsi dengan standar Argon2id.</li>
      <li><strong>Konten Undangan:</strong> Nama mempelai, tanggal acara, lokasi acara, kisah cinta, dan foto galeri yang diunggah.</li>
      <li><strong>Data Tamu & RSVP:</strong> Nama tamu undangan, status konfirmasi kehadiran, jumlah orang, serta pesan ucapan doa restu.</li>
    </ul>

    <h2>2. Penggunaan Informasi</h2>
    <p>Kami menggunakan data tersebut semata-mata untuk mengoperasikan layanan undangan digital Anda, memfasilitasi komunikasi RSVP, dan memastikan keamanan platform dari serangan siber atau penyalahgunaan.</p>

    <h2>3. Kebijakan Retensi Data</h2>
    <ul>
      <li>Data konfirmasi kehadiran (RSVP) pada undangan yang telah kedaluwarsa (expired) akan disimpan maksimal selama <strong>90 hari</strong>, setelah itu akan dihapus secara otomatis dan permanen oleh sistem terjadwal (cron harian).</li>
      <li>Data akun yang dihapus (soft-delete) oleh pengguna akan dinonaktifkan dari peredaran publik.</li>
    </ul>

    <h2>4. Keamanan Informasi</h2>
    <p>Kami menerapkan langkah-langkah keamanan berstandar tinggi termasuk proteksi terhadap Cross-Site Scripting (XSS), enkripsi transmisi TLS/HTTPS, Content Security Policy (CSP), dan cookies host-only dengan flag HttpOnly & SameSite=Lax untuk mencegah pembajakan sesi.</p>
  </div>
</body>
</html>`;
}
