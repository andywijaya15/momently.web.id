import type { ErrorHandler, NotFoundHandler } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { logger } from "hono/logger";
import type { AppContext } from "../types";
import { getLandingUrl } from "./host";
import { getSessionToken } from "./auth";

export const securityHeadersMiddleware = secureHeaders({
  xFrameOptions: "DENY",
  xContentTypeOptions: "nosniff",
  referrerPolicy: "strict-origin-when-cross-origin",
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'", "https://challenges.cloudflare.com"],
    styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    fontSrc: ["'self'", "https://fonts.gstatic.com"],
    imgSrc: ["'self'", "data:", "https:"],
    connectSrc: ["'self'"],
    mediaSrc: ["'self'", "https:"],
  },
});

export const requestLogger = logger();

export const errorHandler: ErrorHandler<AppContext> = (err, c) => {
  console.error(`[Error] ${c.req.method} ${c.req.url}:`, err);
  const acceptsHtml = Boolean(c.req.header("accept")?.includes("text/html"));
  if (acceptsHtml) {
    const token = getSessionToken(c);
    if (token) {
      return c.redirect("/dashboard", 302);
    }
    return c.redirect(getLandingUrl(c), 302);
  }
  return c.json(
    {
      success: false,
      error: {
        message: err.message || "Internal Server Error",
      },
    },
    500
  );
};

export const notFoundHandler: NotFoundHandler<AppContext> = (c) => {
  const acceptsHtml = Boolean(c.req.header("accept")?.includes("text/html"));
  if (acceptsHtml) {
    const token = getSessionToken(c);
    if (token) {
      return c.redirect("/dashboard", 302);
    }
    return c.redirect(getLandingUrl(c), 302);
  }
  return c.json(
    {
      success: false,
      error: {
        message: "Not Found",
      },
    },
    404
  );
};
