import fs from "node:fs";
import path from "node:path";
import { createDbClient, initSchema } from "./client";
import { seedDemoData } from "./seed";

function loadDevVars(): Record<string, string> {
  const varsPath = path.resolve(process.cwd(), ".dev.vars");
  const out: Record<string, string> = {};
  if (fs.existsSync(varsPath)) {
    for (const line of fs.readFileSync(varsPath, "utf8").split("\n")) {
      const idx = line.indexOf("=");
      if (idx > 0) {
        out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
      }
    }
  }
  return out;
}

async function main() {
  const vars = loadDevVars();
  const db = createDbClient({
    TURSO_DATABASE_URL: vars.TURSO_DATABASE_URL || process.env.TURSO_DATABASE_URL,
    TURSO_AUTH_TOKEN: vars.TURSO_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN,
  });
  await initSchema(db);
  const res = await seedDemoData(db);
  console.log("Turso DB initialized and seeded demo invitation:", res);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
