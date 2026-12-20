// GET /api/sessions -> sessions running now plus the most recent finished ones (public).
// Only harmless facts are shown: when, who hosted, how long, how many players. Moderation counts stay staff-only.
import { json } from "../../lib/http.js";

const STALE_SECONDS = 30 * 60;

export async function onRequestGet({ env }) {
  const since = Math.floor(Date.now() / 1000) - STALE_SECONDS;
  const live = await env.DB.prepare(
    "SELECT kind, host_name, started_at FROM live WHERE updated_at > ? ORDER BY started_at"
  ).bind(since).all();
  const past = await env.DB.prepare(
    "SELECT id, kind, host_name, started_at, ended_at, max_players FROM sessions ORDER BY started_at DESC LIMIT 60"
  ).all();
  return json({ live: live.results, sessions: past.results }, 200, { "cache-control": "public, max-age=30" });
}
