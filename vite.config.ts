import fs from "node:fs";
import path from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

function momentlyDevAndAssetsPlugin(): Plugin {
  return {
    name: "momently-dev-and-assets",
    configureServer(server) {
      let apiPromise: Promise<{ fetch: (req: Request) => Promise<Response> }> | null = null;

      async function getDevApi() {
        if (!apiPromise) {
          apiPromise = (async () => {
            const env = loadEnv("development", process.cwd(), "");
            const { createDbClient, initSchema } = await import("./src/db/client");
            const { seedDemoData } = await import("./src/db/seed");
            const { createApiApp } = await import("./src/server/api");
            const db = createDbClient({
              TURSO_DATABASE_URL:
                env.TURSO_DATABASE_URL || process.env.TURSO_DATABASE_URL || "file:local.db",
              TURSO_AUTH_TOKEN:
                env.TURSO_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN,
            });
            await initSchema(db);
            await seedDemoData(db, false);
            return createApiApp(db);
          })();
        }
        return apiPromise;
      }

      server.middlewares.use(async (req, res, next) => {
        const url = req.url || "/";
        if (url.startsWith("/assets/") && !url.includes("?import")) {
          const assetsRoot = path.resolve(process.cwd(), "assets");
          const rel = decodeURIComponent(url.slice("/assets/".length).split("?")[0]);
          const filePath = path.resolve(assetsRoot, rel);
          if (
            filePath.startsWith(assetsRoot + path.sep) &&
            filePath.endsWith(".png") &&
            fs.existsSync(filePath) &&
            fs.statSync(filePath).isFile()
          ) {
            res.setHeader("Content-Type", "image/png");
            fs.createReadStream(filePath).pipe(res);
            return;
          }
        }

        if (url.startsWith("/api/")) {
          try {
            const api = await getDevApi();
            const chunks: Buffer[] = [];
            for await (const chunk of req) {
              chunks.push(Buffer.from(chunk));
            }
            const bodyBuf = Buffer.concat(chunks);
            const fullUrl = `http://${req.headers.host || "localhost:5173"}${url}`;
            const webReq = new Request(fullUrl, {
              method: req.method || "GET",
              headers: req.headers as Record<string, string>,
              body:
                req.method && !["GET", "HEAD"].includes(req.method) && bodyBuf.length > 0
                  ? bodyBuf
                  : undefined,
            });
            const webRes = await api.fetch(webReq);
            res.statusCode = webRes.status;
            webRes.headers.forEach((v, k) => res.setHeader(k, v));
            const outBuf = Buffer.from(await webRes.arrayBuffer());
            res.end(outBuf);
            return;
          } catch (err) {
            next(err);
            return;
          }
        }

        next();
      });
    },
    closeBundle() {
      // Copy runtime pixel-art folders into dist/assets for production deployment
      const srcRoot = path.resolve(process.cwd(), "assets");
      const dstRoot = path.resolve(process.cwd(), "dist", "assets");
      for (const dir of ["backgrounds", "characters", "props", "tiles", "ui"]) {
        const s = path.join(srcRoot, dir);
        const d = path.join(dstRoot, dir);
        if (fs.existsSync(s)) {
          fs.mkdirSync(d, { recursive: true });
          fs.cpSync(s, d, { recursive: true });
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), momentlyDevAndAssetsPlugin()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
