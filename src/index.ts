import { Hono } from "hono";
import type { AppContext } from "./types";
import {
  securityHeadersMiddleware,
  requestLogger,
  errorHandler,
  notFoundHandler,
} from "./lib/middleware";
import { i18nMiddleware } from "./lib/i18n";
import health from "./routes/health";
import auth from "./routes/auth";
import dashboard from "./routes/dashboard";
import { payment } from "./routes/payment";
import { admin } from "./routes/admin";
import { renderLanding } from "./routes/landing";
import { renderTermsPage, renderPrivacyPage } from "./views/legal";
import { handlePublicInvitation } from "./routes/invitation";
import { parseHost, getLandingUrl, isLocalEnvironment } from "./lib/host";
import {
  requireAuth,
  requireVerified,
  requireAdmin,
  getSessionToken,
  validateSession,
} from "./lib/auth";
import { handleScheduledCron } from "./lib/cron";

const app = new Hono<AppContext>();

// Global Middlewares
app.use("*", requestLogger);
app.use("*", i18nMiddleware);
app.use("*", securityHeadersMiddleware);

// Error Handling
app.onError(errorHandler);
app.notFound(notFoundHandler);

// Host Routing Middleware
app.use("*", async (c, next) => {
  const hostInfo = await parseHost(c);
  // console.log("DEBUG parseHost:", c.req.header("host"), c.req.header("x-forwarded-host"), hostInfo);

  // 1. Landing Page: momently.web.id atau www.momently.web.id (atau root di dev)
  if (hostInfo.type === "landing") {
    const path = c.req.path;
    if (path === "/" || path === "") {
      const token = getSessionToken(c);
      if (token) {
        const sessionData = await validateSession(c.env.DB, token, c.env.JWT_SECRET);
        if (sessionData) {
          const isLocal = isLocalEnvironment(c);
          return c.redirect(isLocal ? "/dashboard" : "https://app.momently.web.id/dashboard", 302);
        }
      }
      return renderLanding(c);
    }
    if (path === "/terms") {
      return c.html(renderTermsPage(c.get("lang"), c.get("t")));
    }
    if (path === "/privacy") {
      return c.html(renderPrivacyPage(c.get("lang"), c.get("t")));
    }
    // Di lingkungan dev lokal, jangan redirect ke domain eksternal agar pengujian browser lancar
    const isProduction = Boolean(c.req.header("cf-ray") || c.env.ENVIRONMENT === "production");
    if (!isProduction) {
      await next();
      return;
    }
    // Jika di produksi dan user mengakses rute app dari domain landing, arahkan ke subdomain app
    const url = new URL(c.req.url);
    return c.redirect(`https://app.momently.web.id${url.pathname}${url.search}`, 302);
  }

  // 2. Public Invitation: {slug}.momently.web.id
  if (hostInfo.type === "invitation") {
    return handlePublicInvitation(c, hostInfo.slug);
  }

  // 3. Reserved Subdomain
  if (hostInfo.type === "reserved") {
    if (hostInfo.slug === "admin") {
      return c.redirect("https://app.momently.web.id/admin", 302);
    }
    const acceptsHtml = Boolean(c.req.header("accept")?.includes("text/html"));
    if (acceptsHtml) {
      return c.redirect(getLandingUrl(c), 302);
    }
    return c.json(
      {
        success: false,
        error: {
          code: "RESERVED_SUBDOMAIN",
          message: `Subdomain '${hostInfo.slug}' dilindungi dan tidak dapat digunakan.`,
        },
      },
      404
    );
  }

  // 4. App & API: app.momently.web.id (atau localhost dev fallback)
  await next();
});

// App & API Routes
app.route("/health", health);
app.route("/auth", auth);
app.route("/api", dashboard);
app.route("/dashboard", dashboard);
app.route("/admin", admin);
app.route("/", payment);

app.get("/terms", (c) => c.html(renderTermsPage(c.get("lang"), c.get("t"))));
app.get("/privacy", (c) => c.html(renderPrivacyPage(c.get("lang"), c.get("t"))));

// Protected endpoints untuk verifikasi middleware auth
app.get("/api/user-only", requireAuth, (c) => {
  return c.json({ success: true, user: c.get("user") });
});

app.get("/api/verified-only", requireAuth, requireVerified, (c) => {
  return c.json({ success: true, message: "Akses user terverifikasi berhasil." });
});

app.get("/api/admin-only", requireAuth, requireAdmin, (c) => {
  return c.json({ success: true, message: "Akses admin berhasil." });
});

// Endpoint untuk menjalankan cron jobs secara manual (Admin / Testing)
app.post("/api/cron/run", requireAuth, requireAdmin, async (c) => {
  const result = await handleScheduledCron(c.env.DB);
  return c.json({
    success: true,
    message: "Cron trigger harian berhasil dieksekusi.",
    data: result,
  });
});

// Root route pada app.momently.web.id
app.get("/", async (c) => {
  const token = getSessionToken(c);
  if (token) {
    const sessionData = await validateSession(c.env.DB, token, c.env.JWT_SECRET);
    if (sessionData) {
      return c.redirect("/dashboard", 302);
    }
  }
  return c.redirect(getLandingUrl(c), 302);
});

export default {
  fetch: app.fetch,
  async scheduled(
    event: ScheduledEvent,
    env: AppContext["Bindings"],
    ctx: ExecutionContext
  ) {
    ctx.waitUntil(handleScheduledCron(env.DB));
  },
};
