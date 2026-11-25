import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

function momentlyDevAndAssetsPlugin(): Plugin {
  return {
    name: "momently-dev-and-assets",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || "/";
        if (url.startsWith("/assets/")) {
          const rel = decodeURIComponent(url.slice("/assets/".length).split("?")[0]);
          const filePath = path.resolve(process.cwd(), "assets", rel);
          if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            res.setHeader(
              "Content-Type",
              filePath.endsWith(".json") ? "application/json" : "image/png"
            );
            fs.createReadStream(filePath).pipe(res);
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
    emptyOutDir: false,
  },
});
