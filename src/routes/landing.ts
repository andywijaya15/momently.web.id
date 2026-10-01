import type { Context } from "hono";
import { html } from "hono/html";
import type { AppContext } from "../types";

export function renderLanding(c: Context<AppContext>) {
  const isLocal =
    !c.req.header("cf-ray") &&
    (c.req.url.includes("localhost") ||
      c.req.url.includes("127.0.0.1") ||
      c.env.ENVIRONMENT !== "production");
  const authGoogleUrl = isLocal ? "/auth/google" : "https://app.momently.web.id/auth/google";
  const errorMessage = c.req.query("error");
  const lang = c.get("lang") || "en";
  const t = c.get("t");

  const content = html`<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${t("common.brand")} — ${t("common.tagline")}</title>
  <meta name="description" content="${t("landing.hero_subtitle")}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600;1,400;1,500&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --color-putty: #c4c3b6;
      --color-ink: #000000;
      --color-bone: #e7e5e4;
      --color-chalk: #ebebeb;
      --color-vellum: #dfdcd5;
      --color-graphite: #595855;
      --color-paper: #ffffff;
      --font-serif: 'Playfair Display', Georgia, serif;
      --font-sans: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      --radius-cards: 9px;
      --radius-buttons: 28.8px;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      background-color: var(--color-putty);
      color: var(--color-ink);
      font-family: var(--font-sans);
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
    }
    a {
      color: inherit;
    }

    /* ERROR BANNER */
    .error-banner {
      background: #fef2f2;
      border-bottom: 1px solid #fecaca;
      color: #991b1b;
      padding: 12px 24px;
      font-size: 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .error-banner-content {
      display: flex;
      align-items: center;
      gap: 10px;
      max-width: 1240px;
      margin: 0 auto;
      width: 100%;
    }
    .error-banner-close {
      text-decoration: none;
      font-size: 20px;
      line-height: 1;
      color: #991b1b;
      cursor: pointer;
      padding: 0 4px;
    }

    /* HEADER */
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 24px 32px;
      max-width: 1240px;
      margin: 0 auto;
    }
    .brand-group {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      text-decoration: none;
      color: var(--color-ink);
    }
    .brand-monogram {
      width: 34px;
      height: 34px;
      border: 1.5px solid var(--color-ink);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: var(--font-serif);
      font-size: 18px;
      font-weight: 600;
      line-height: 1;
    }
    .brand-name {
      font-family: var(--font-serif);
      font-size: 24px;
      font-weight: 600;
      letter-spacing: -0.5px;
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
    .btn-header-auth {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      text-decoration: none;
      background-color: var(--color-ink);
      color: var(--color-paper);
      font-size: 13.5px;
      font-weight: 500;
      padding: 9px 20px;
      border-radius: var(--radius-buttons);
      border: 1px solid var(--color-ink);
      transition: opacity 0.2s ease, transform 0.1s ease;
    }
    .btn-header-auth:hover {
      opacity: 0.88;
    }
    .btn-header-auth:active {
      transform: scale(0.99);
    }

    /* HERO SECTION */
    .hero-container {
      max-width: 1240px;
      margin: 40px auto 90px;
      padding: 0 32px;
      display: grid;
      grid-template-columns: 1.15fr 0.85fr;
      gap: 56px;
      align-items: center;
    }
    .hero-label {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 1.6px;
      text-transform: uppercase;
      color: var(--color-graphite);
      margin-bottom: 16px;
    }
    .hero-title {
      font-family: var(--font-serif);
      font-size: clamp(38px, 4.8vw, 64px);
      line-height: 1.08;
      font-weight: 500;
      letter-spacing: -1.2px;
      margin-bottom: 24px;
    }
    .hero-title em {
      font-style: italic;
      font-weight: 400;
    }
    .hero-subtitle {
      font-size: 16.5px;
      color: var(--color-graphite);
      line-height: 1.65;
      margin-bottom: 36px;
      max-width: 540px;
    }
    .cta-action-area {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
    }
    .btn-cta-google {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      background-color: var(--color-ink);
      color: var(--color-paper);
      text-decoration: none;
      font-size: 15px;
      font-weight: 500;
      padding: 13px 28px;
      border-radius: var(--radius-buttons);
      border: 1px solid var(--color-ink);
      transition: opacity 0.2s ease, transform 0.1s ease;
    }
    .btn-cta-google:hover {
      opacity: 0.88;
    }
    .btn-cta-google:active {
      transform: scale(0.99);
    }
    .cta-caption {
      font-size: 12.5px;
      color: var(--color-graphite);
    }

    /* SPECIMEN PREVIEW CARD */
    .specimen-wrapper {
      position: relative;
    }
    .specimen-card {
      background: var(--color-bone);
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-cards);
      padding: 36px 32px;
      box-shadow: 0 4px 24px rgba(0, 0, 0, 0.04);
    }
    .specimen-browser-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      border-bottom: 1px solid var(--color-vellum);
      padding-bottom: 16px;
      margin-bottom: 28px;
    }
    .specimen-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--color-vellum);
    }
    .specimen-url {
      font-size: 11.5px;
      color: var(--color-graphite);
      margin-left: 6px;
      letter-spacing: 0.2px;
    }
    .specimen-meta {
      font-size: 12px;
      font-weight: 500;
      letter-spacing: 1.2px;
      text-transform: uppercase;
      color: var(--color-graphite);
      margin-bottom: 12px;
    }
    .specimen-couple {
      font-family: var(--font-serif);
      font-size: 34px;
      font-weight: 500;
      letter-spacing: -0.6px;
      margin-bottom: 14px;
      line-height: 1.2;
    }
    .specimen-date {
      font-size: 13.5px;
      color: var(--color-graphite);
      margin-bottom: 24px;
    }
    .specimen-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 20px;
      border-top: 1px dashed var(--color-vellum);
      font-size: 12px;
      color: var(--color-graphite);
    }
    .specimen-status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 500;
      color: var(--color-ink);
    }

    /* INK ROOM (DARK SECTION) */
    .ink-section {
      background-color: var(--color-ink);
      color: var(--color-paper);
      padding: 100px 32px;
    }
    .ink-container {
      max-width: 1240px;
      margin: 0 auto;
    }
    .ink-header {
      text-align: center;
      max-width: 720px;
      margin: 0 auto 64px;
    }
    .ink-eyebrow {
      font-size: 11.5px;
      font-weight: 600;
      letter-spacing: 1.6px;
      text-transform: uppercase;
      color: var(--color-ash);
      margin-bottom: 16px;
    }
    .ink-title {
      font-family: var(--font-serif);
      font-size: clamp(32px, 4vw, 48px);
      font-weight: 500;
      letter-spacing: -0.8px;
      line-height: 1.15;
    }
    .ink-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 36px;
    }
    .ink-card {
      border-top: 1px solid #2a2a2a;
      padding-top: 24px;
    }
    .ink-card-num {
      font-family: var(--font-serif);
      font-size: 15px;
      color: var(--color-ash);
      margin-bottom: 16px;
    }
    .ink-card h3 {
      font-family: var(--font-serif);
      font-size: 22px;
      font-weight: 500;
      margin-bottom: 12px;
      letter-spacing: -0.3px;
    }
    .ink-card p {
      font-size: 14px;
      line-height: 1.65;
      color: #b5b5b5;
    }

    /* CALLOUT CARD SECTION */
    .closing-section {
      max-width: 1240px;
      margin: 90px auto;
      padding: 0 32px;
    }
    .closing-card {
      background: var(--color-bone);
      border: 1px solid var(--color-vellum);
      border-radius: var(--radius-cards);
      padding: 64px 40px;
      text-align: center;
      max-width: 860px;
      margin: 0 auto;
    }
    .closing-title {
      font-family: var(--font-serif);
      font-size: clamp(28px, 3.5vw, 42px);
      font-weight: 500;
      letter-spacing: -0.8px;
      margin-bottom: 16px;
      line-height: 1.2;
    }
    .closing-desc {
      font-size: 15.5px;
      color: var(--color-graphite);
      max-width: 540px;
      margin: 0 auto 32px;
    }

    /* FOOTER */
    .footer {
      background: var(--color-chalk);
      border-top: 1px solid var(--color-vellum);
      text-align: center;
      padding: 44px 24px;
      font-size: 13px;
      color: var(--color-graphite);
    }
    .footer-links {
      margin-bottom: 16px;
    }
    .footer-links a {
      color: var(--color-ink);
      text-decoration: none;
      margin: 0 12px;
      transition: opacity 0.2s;
    }
    .footer-links a:hover {
      opacity: 0.7;
    }

    /* RESPONSIVE */
    @media (max-width: 900px) {
      .hero-container {
        grid-template-columns: 1fr;
        gap: 44px;
        margin: 20px auto 60px;
      }
      .hero-subtitle {
        max-width: 100%;
      }
      .specimen-card {
        padding: 28px 24px;
      }
    }
    @media (max-width: 600px) {
      .header {
        padding: 16px 20px;
      }
      .hero-container {
        padding: 0 20px;
      }
      .ink-section {
        padding: 60px 20px;
      }
      .closing-section {
        padding: 0 20px;
        margin: 60px auto;
      }
      .closing-card {
        padding: 40px 20px;
      }
      .btn-cta-google {
        width: 100%;
        justify-content: center;
      }
    }
  </style>
</head>
<body>
  ${errorMessage ? html`
    <div class="error-banner">
      <div class="error-banner-content">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
        <span>${errorMessage}</span>
      </div>
      <a href="/" class="error-banner-close" aria-label="Tutup">&times;</a>
    </div>
  ` : ""}
  <header class="header">
    <a href="/" class="brand-group">
      <span class="brand-monogram">M</span>
      <span class="brand-name">${t("common.brand")}</span>
    </a>
    <nav style="display: flex; align-items: center; gap: 16px;">
      <div class="lang-switch">
        <a href="?lang=en" class="${lang === 'en' ? 'active-lang' : ''}">EN</a>
        <span>|</span>
        <a href="?lang=id" class="${lang === 'id' ? 'active-lang' : ''}">ID</a>
      </div>
      <a href="${authGoogleUrl}" class="btn-header-auth">
        <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#ffffff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
          <path fill="#ffffff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
          <path fill="#ffffff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
          <path fill="#ffffff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
        </svg>
        <span>${t("nav.login")}</span>
      </a>
    </nav>
  </header>

  <main>
    <section class="hero-container">
      <div class="hero-content">
        <div class="hero-label">${t("landing.hero_label")}</div>
        <h1 class="hero-title">${t("landing.hero_title_p1")} <em>${t("landing.hero_title_em")}</em>.</h1>
        <p class="hero-subtitle">
          ${t("landing.hero_subtitle")}
        </p>
        <div class="cta-action-area">
          <a href="${authGoogleUrl}" class="btn-cta-google">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#ffffff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#ffffff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#ffffff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
              <path fill="#ffffff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
            </svg>
            <span>${t("landing.start_google")}</span>
          </a>
          <span class="cta-caption">${t("landing.cta_caption")}</span>
        </div>
      </div>

      <div class="specimen-wrapper">
        <div class="specimen-card">
          <div class="specimen-browser-bar">
            <span class="specimen-dot"></span>
            <span class="specimen-dot"></span>
            <span class="specimen-dot"></span>
            <span class="specimen-url">momently.web.id/raden-amira</span>
          </div>
          <div class="specimen-meta">${t("landing.specimen_preview")}</div>
          <h2 class="specimen-couple">${t("landing.specimen_names")}</h2>
          <p class="specimen-date">${t("landing.specimen_date")}</p>
          <div class="specimen-footer">
            <span class="specimen-status">${t("landing.specimen_rsvp_active")}</span>
            <span>${t("landing.specimen_guests_attending")}</span>
          </div>
        </div>
      </div>
    </section>

    <section class="ink-section">
      <div class="ink-container">
        <div class="ink-header">
          <div class="ink-eyebrow">${t("landing.features_eyebrow")}</div>
          <h2 class="ink-title">${t("landing.features_title")}</h2>
        </div>
        <div class="ink-grid">
          <div class="ink-card">
            <div class="ink-card-num">01</div>
            <h3>${t("landing.feature_1_title")}</h3>
            <p>${t("landing.feature_1_desc")}</p>
          </div>
          <div class="ink-card">
            <div class="ink-card-num">02</div>
            <h3>${t("landing.feature_2_title")}</h3>
            <p>${t("landing.feature_2_desc")}</p>
          </div>
          <div class="ink-card">
            <div class="ink-card-num">03</div>
            <h3>${t("landing.feature_3_title")}</h3>
            <p>${t("landing.feature_3_desc")}</p>
          </div>
        </div>
      </div>
    </section>

    <section class="closing-section">
      <div class="closing-card">
        <h2 class="closing-title">${t("landing.closing_title")}</h2>
        <p class="closing-desc">
          ${t("landing.closing_desc")}
        </p>
        <a href="${authGoogleUrl}" class="btn-cta-google" style="margin: 0 auto;">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#ffffff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#ffffff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#ffffff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
            <path fill="#ffffff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
          </svg>
          <span>${t("landing.start_now")}</span>
        </a>
      </div>
    </section>
  </main>

  <footer class="footer">
    <div class="footer-links">
      <a href="/terms">${t("common.terms")}</a>
      <span>•</span>
      <a href="/privacy">${t("common.privacy")}</a>
    </div>
    <p>&copy; 2026 ${t("common.brand")}. ${t("common.all_rights_reserved")}</p>
  </footer>
</body>
</html>`;

  return c.html(content);
}
