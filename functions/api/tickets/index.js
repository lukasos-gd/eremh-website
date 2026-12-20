// GET /api/tickets -> open tickets as of the bot's last update (staff only).
import { json } from "../../../lib/http.js";
import { requireStaff } from "../../../lib/auth.js";

export async function onRequestGet({ request, env }) {
  const { response } = await requireStaff(request, env);
  if (response) return response;
  const { results } = await env.DB.prepare(
    "SELECT channel_id, user_id, user_name, category, claimed_by, created_at, updated_at FROM tickets ORDER BY created_at"
  ).all();
  const updated = results.reduce((m, t) => Math.max(m, t.updated_at), 0);
  return json({ tickets: results, updated_at: updated || null });
}
