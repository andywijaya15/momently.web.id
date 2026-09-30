import { Hono } from "hono";
import type { AppContext } from "../types";
import { getSetting } from "../db";

const health = new Hono<AppContext>();

health.get("/", async (c) => {
  let dbStatus = "unconfigured";
  try {
    if (c.env?.DB) {
      const pricing = await getSetting<{ upgrade_price: number }>(
        c.env.DB,
        "pricing"
      );
      if (pricing && pricing.upgrade_price > 0) {
        dbStatus = "connected";
      }
    }
  } catch (err) {
    console.error("Health check DB error:", err);
    dbStatus = "error";
  }

  return c.json(
    {
      status: "ok",
      database: dbStatus,
      timestamp: new Date().toISOString(),
    },
    200
  );
});

export default health;
