import { createDbClient, initSchema } from "./db/client";
import { seedDemoData } from "./db/seed";
import { createApiApp } from "./server/api";

export interface Env {
  TURSO_DATABASE_URL?: string;
  TURSO_AUTH_TOKEN?: string;
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
}

let initialized = false;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      const db = createDbClient(env);
      if (!initialized) {
        await initSchema(db);
        await seedDemoData(db);
        initialized = true;
      }
      const api = createApiApp(db);
      return api.fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
