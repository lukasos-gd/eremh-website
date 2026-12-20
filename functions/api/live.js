// GET /api/live -> sessions running right now (public). The bot refreshes this every few minutes;
// anything not refreshed for 30 minutes is treated as stale (for example if the bot is offline).
import { json } from "../../lib/http.js";

const STALE_SECONDS = 30 * 60;

export async function onRequestGet({ env }) {
  const since = Math.floor(Date.now() / 1000) - STALE_SECONDS;
  const { results } = await env.DB.prepare(
    "SELECT kind, host_name, started_at FROM live WHERE updated_at > ? ORDER BY started_at"
  ).bind(since).all();
  return json({ live: results }, 200, { "cache-control": "public, max-age=15" });
}
