import React, { useEffect, useState } from "react";
import { LandingPage } from "./pages/LandingPage";
import { DashboardPage } from "./pages/DashboardPage";
import { PublicInvitationPage } from "./pages/PublicInvitationPage";
import { RESERVED_SLUGS } from "./server/slug";

export type RouteTarget =
  | { page: "landing" }
  | { page: "dashboard" }
  | { page: "invitation"; slug: string };

export function resolveRoute(hostname: string, pathname: string): RouteTarget {
  const host = hostname.toLowerCase().split(":")[0];

  // 1. Explicit path routing (/u/:slug) always wins even on app.momently.web.id
  if (pathname.startsWith("/u/")) {
    const slug = pathname.slice(3).split("/")[0].trim().toLowerCase();
    if (slug) return { page: "invitation", slug };
  }

  // 2. Subdomain routing on *.momently.web.id
  if (host.endsWith(".momently.web.id")) {
    const sub = host.slice(0, -".momently.web.id".length);
    if (sub === "app" || sub === "admin") {
      return { page: "dashboard" };
    }
    if (sub && sub !== "www" && !RESERVED_SLUGS.has(sub)) {
      return { page: "invitation", slug: sub };
    }
  }

  if (pathname.startsWith("/dashboard") || pathname.startsWith("/auth")) {
    return { page: "dashboard" };
  }

  return { page: "landing" };
}

export const App: React.FC = () => {
  const [pathname, setPathname] = useState<string>(
    typeof window !== "undefined" ? window.location.pathname : "/"
  );

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = (nextPath: string) => {
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", nextPath);
      setPathname(nextPath);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const hostname =
    typeof window !== "undefined" ? window.location.hostname : "localhost";
  const route = resolveRoute(hostname, pathname);

  if (route.page === "invitation") {
    return <PublicInvitationPage slug={route.slug} />;
  }
  if (route.page === "dashboard") {
    return <DashboardPage onNavigate={navigate} />;
  }
  return <LandingPage onNavigate={navigate} />;
};
