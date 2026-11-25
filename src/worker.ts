import { createDbClient, initSchema } from "./db/client";
import { seedDemoData } from "./db/seed";
import { createApiApp } from "./server/api";

export interface Env {
  TURSO_DATABASE_URL?: string;
  TURSO_AUTH_TOKEN?: string;
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
}

let initPromise: Promise<ReturnType<typeof createApiApp>> | null = null;

function getOrInitApi(env: Env): Promise<ReturnType<typeof createApiApp>> {
  if (!initPromise) {
    initPromise = (async () => {
      const db = createDbClient(env);
      await initSchema(db);
      await seedDemoData(db, false);
      return createApiApp(db);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      const api = await getOrInitApi(env);
      return api.fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
