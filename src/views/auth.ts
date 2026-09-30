import { html } from "hono/html";

export function renderLoginPage(error?: string) {
  return html`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Masuk — Momently</title>
  <meta name="description" content="Masuk ke dashboard Momently menggunakan akun Google Anda.">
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
      align-items: center;
      justify-content: center;
      padding: 24px;
      -webkit-font-smoothing: antialiased;
    }
    .brand-logo {
      font-family: var(--font-serif);
      font-size: 32px;
      font-weight: 600;
      text-decoration: none;
      color: var(--color-ink);
      margin-bottom: 24px;
      letter-spacing: -0.5px;
    }
    .card {
      background: var(--color-bone);
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-cards);
      padding: 44px 36px;
      width: 100%;
      max-width: 420px;
      text-align: center;
    }
    h1 {
      font-family: var(--font-serif);
      font-size: 26px;
      font-weight: 500;
      letter-spacing: -0.5px;
      margin-bottom: 10px;
    }
    .subtitle {
      font-size: 14px;
      line-height: 1.5;
      color: var(--color-graphite);
      margin-bottom: 32px;
    }
    .error-box {
      background: #fee2e2;
      border: 1px solid #f87171;
      color: #b91c1c;
      padding: 12px 14px;
      border-radius: 6px;
      font-size: 13px;
      margin-bottom: 24px;
      text-align: left;
    }
    .btn-google {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      width: 100%;
      background: var(--color-ink);
      color: var(--color-paper);
      border: 1px solid var(--color-ink);
      padding: 14px 24px;
      border-radius: var(--radius-buttons);
      font-size: 14.5px;
      font-weight: 500;
      text-decoration: none;
      transition: opacity 0.2s ease, transform 0.1s ease;
    }
    .btn-google:hover {
      opacity: 0.88;
    }
    .btn-google:active {
      transform: scale(0.99);
    }
    .btn-google svg {
      flex-shrink: 0;
    }
    .notice {
      margin-top: 28px;
      font-size: 12px;
      line-height: 1.5;
      color: var(--color-graphite);
    }
    .notice a {
      color: var(--color-ink);
      text-decoration: underline;
    }
    .back-home {
      margin-top: 20px;
      font-size: 13px;
    }
    .back-home a {
      color: var(--color-graphite);
      text-decoration: none;
      transition: color 0.2s;
    }
    .back-home a:hover {
      color: var(--color-ink);
      text-decoration: underline;
    }
  </style>
</head>
<body>
  <a href="/" class="brand-logo">Momently</a>
  <div class="card">
    <h1>Selamat Datang</h1>
    <p class="subtitle">Masuk atau daftarkan akun Anda dengan cepat dan aman menggunakan akun Google.</p>

    ${error ? html`<div class="error-box">${error}</div>` : ""}

    <a href="/auth/google" class="btn-google">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#ffffff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
        <path fill="#ffffff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
        <path fill="#ffffff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
        <path fill="#ffffff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
      </svg>
      <span>Lanjutkan dengan Google</span>
    </a>

    <p class="notice">
      Dengan melanjutkan, Anda menyetujui <a href="/terms">Syarat & Ketentuan</a> serta <a href="/privacy">Kebijakan Privasi</a> Momently.
    </p>
  </div>

  <div class="back-home">
    <a href="/">← Kembali ke Halaman Utama</a>
  </div>
</body>
</html>`;
}

export function renderRegisterPage(error?: string) {
  return renderLoginPage(error);
}

export function renderVerificationResultPage(success: boolean, emailOrMessage: string) {
  return renderLoginPage(success ? undefined : emailOrMessage);
}
