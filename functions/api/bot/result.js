// POST /api/bot/result {id, ok, message, data} -> the bot reports what happened to a request (Bearer INGEST_SECRET).
import { json, fail } from "../../../lib/http.js";
import { safeEqual } from "../../../lib/crypto.js";
import { str } from "../../../lib/validate.js";

export async function onRequestPost({ request, env }) {
  if (!env.INGEST_SECRET) return fail(500, "Not set up (missing INGEST_SECRET).");
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ") || !(await safeEqual(auth.slice(7), env.INGEST_SECRET))) return fail(401, "Bad secret.");
  let body;
  try { body = JSON.parse(await request.text()); } catch { return fail(400, "Invalid JSON."); }
  const id = str(body && body.id, 50);
  if (!id) return fail(400, "Missing id.");
  let data = null;
  if (body.data && typeof body.data === "object") { data = JSON.stringify(body.data); if (data.length > 2000) data = null; }
  await env.DB.prepare("UPDATE requests SET status=?, result=?, data=?, done_at=? WHERE id=? AND status='sent'")
    .bind(body.ok ? "done" : "failed", str(body.message, 500), data, Math.floor(Date.now() / 1000), id).run();
  return json({ ok: true });
}
