// GET /api/applications -> the application forms, plus your own applications and how they went (logged-in members).
import { json } from "../../../lib/http.js";
import { requireLogin } from "../../../lib/auth.js";

export async function onRequestGet({ request, env }) {
  const { session, response } = await requireLogin(request, env);
  if (response) return response;
  const forms = await env.DB.prepare("SELECT id, title, description, questions, open, builtin FROM app_forms ORDER BY builtin DESC, title").all();
  const mine = await env.DB.prepare(
    "SELECT id, form_id, form_title, status, submitted_at, decided_at, reason FROM applications WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 20"
  ).bind(session.uid).all();
  return json({
    forms: forms.results.map((f) => ({ id: f.id, title: f.title, description: f.description, questions: parseList(f.questions), open: f.open === 1, builtin: f.builtin === 1 })),
    mine: mine.results,
  });
}

export function parseList(text) {
  try { const v = JSON.parse(text); return Array.isArray(v) ? v : []; } catch { return []; }
}
