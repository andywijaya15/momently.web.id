import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { AppContext, Language, TranslateFn } from "../types";
import { en } from "../locales/en";
import { id } from "../locales/id";

const dictionaries: Record<Language, Record<string, string>> = {
  en,
  id,
};

export const LANG_COOKIE_NAME = "momently_lang";

export function resolveLanguage(c: Context<AppContext>): Language {
  const queryLang = c.req.query("lang")?.toLowerCase();
  if (queryLang === "en" || queryLang === "id") {
    return queryLang;
  }

  const cookieLang = getCookie(c, LANG_COOKIE_NAME)?.toLowerCase();
  if (cookieLang === "en" || cookieLang === "id") {
    return cookieLang;
  }

  const acceptHeader = c.req.header("accept-language")?.toLowerCase() || "";
  if (acceptHeader.startsWith("id")) {
    return "id";
  }

  return "en";
}

export function createTranslator(lang: Language): TranslateFn {
  const dict = dictionaries[lang] || dictionaries.en;
  const fallbackDict = dictionaries.en;

  return (key: string, params?: Record<string, string | number>): string => {
    let text = dict[key] ?? fallbackDict[key] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
      }
    }
    return text;
  };
}

export const i18nMiddleware: MiddlewareHandler<AppContext> = async (c, next) => {
  const lang = resolveLanguage(c);
  const queryLang = c.req.query("lang")?.toLowerCase();

  if (queryLang === "en" || queryLang === "id") {
    const isSecure =
      c.req.url.startsWith("https://") ||
      c.env.ENVIRONMENT === "production" ||
      c.req.header("x-forwarded-proto") === "https";

    setCookie(c, LANG_COOKIE_NAME, queryLang, {
      path: "/",
      maxAge: 365 * 24 * 3600,
      sameSite: "Lax",
      secure: isSecure,
    });
  }

  c.set("lang", lang);
  c.set("t", createTranslator(lang));

  await next();
};
