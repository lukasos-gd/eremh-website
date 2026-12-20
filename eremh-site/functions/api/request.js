// GET /api/request?id= -> how one of your own requests to the bot is going.
import { json, fail } from "../../lib/http.js";
import { requireLogin } from "../../lib/auth.js";
import { EXPIRE_SECONDS } from "../../lib/queue.js";

export async function onRequestGet({ request, env }) {
  const { session, response } = await requireLogin(request, env);
  if (response) return response;
  const id = (new URL(request.url).searchParams.get("id") || "").slice(0, 50);
  const row = await env.DB.prepare("SELECT status, result, data, created_at FROM requests WHERE id = ? AND user_id = ?").bind(id, session.uid).first();
  if (!row) return fail(404, "Unknown request.");
  let status = row.status, message = row.result;
  if (status === "pending" && row.created_at < Math.floor(Date.now() / 1000) - EXPIRE_SECONDS) {
    status = "failed"; message = "The bot didn't answer. It may be offline. Nothing was done.";
  }
  let data = null;
  try { data = row.data ? JSON.parse(row.data) : null; } catch { /* ignore */ }
  return json({ status, message, data });
}
