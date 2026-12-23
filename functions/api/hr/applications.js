// GET /api/hr/applications -> every application the bot told us about (HR only). ?id=N gives one with its answers.
import { json, fail } from "../../../lib/http.js";
import { requireHr } from "../../../lib/auth.js";

export async function onRequestGet({ request, env }) {
  const { response } = await requireHr(request, env);
  if (response) return response;
  const id = new URL(request.url).searchParams.get("id");
  if (id !== null) {
    const n = Number(id);
    if (!Number.isInteger(n) || n < 1) return fail(400, "Invalid application.");
    const row = await env.DB.prepare("SELECT * FROM applications WHERE id = ?").bind(n).first();
    if (!row) return fail(404, "Unknown application.");
    let answers = [];
    try { const v = JSON.parse(row.answers); if (Array.isArray(v)) answers = v; } catch { /* leave empty */ }
    return json({ application: { ...row, answers } });
  }
  const { results } = await env.DB.prepare(
    `SELECT id, form_id, form_title, user_id, user_name, status, source, submitted_at, decided_at, decided_by, reason
     FROM applications ORDER BY (status = 'pending') DESC, submitted_at DESC LIMIT 200`
  ).all();
  return json({ applications: results });
}
