import type { User, Session } from "./db/types";

export type Bindings = {
  DB: D1Database;
  BUCKET: R2Bucket;
  ENVIRONMENT?: string;
  ADMIN_EMAILS?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  JWT_SECRET?: string;
  PAYMENT_SECRET_KEY?: string;
  PAYMENT_WEBHOOK_SECRET?: string;
  MIDTRANS_SERVER_KEY?: string;
  MIDTRANS_CLIENT_KEY?: string;
  MIDTRANS_IS_PRODUCTION?: string;
  APP_URL?: string;
};

export type Language = "en" | "id";
export type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

export type Variables = {
  user?: User;
  session?: Session;
  lang: Language;
  t: TranslateFn;
};

export type AppContext = {
  Bindings: Bindings;
  Variables: Variables;
};
