// GET /api/leaderboard -> richest members (logged-in members only).
import { json } from "../../lib/http.js";
import { requireLogin } from "../../lib/auth.js";

const FRESH_SECONDS = 2 * 24 * 3600;

export async function onRequestGet({ request, env }) {
  const { session, response } = await requireLogin(request, env);
  if (response) return response;
  const since = Math.floor(Date.now() / 1000) - FRESH_SECONDS;
  const { results } = await env.DB.prepare(
    "SELECT user_id, name, wallet + bank AS total FROM balances WHERE updated_at > ? ORDER BY total DESC, user_id LIMIT 25"
  ).bind(since).all();
  return json({
    me: session.uid,
    rows: results.map((r, i) => ({ rank: i + 1, id: r.user_id, name: r.name, total: r.total })),
  });
}
