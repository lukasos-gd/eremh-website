// GET /api/bot/pending -> the bot collects the requests that are waiting (Bearer INGEST_SECRET).
import { json, fail } from "../../../lib/http.js";
import { safeEqual } from "../../../lib/crypto.js";
import { EXPIRE_SECONDS, SENT_TIMEOUT } from "../../../lib/queue.js";

const KEEP_SECONDS = 7 * 24 * 3600;

export async function onRequestGet({ request, env }) {
  if (!env.INGEST_SECRET) return fail(500, "Not set up (missing INGEST_SECRET).");
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ") || !(await safeEqual(auth.slice(7), env.INGEST_SECRET))) return fail(401, "Bad secret.");

  const now = Math.floor(Date.now() / 1000);
  // too old to run safely -> dropped; picked up but never answered -> failed (never run twice)
  await env.DB.batch([
    env.DB.prepare("UPDATE requests SET status='failed', result='Expired before the bot could do it. Nothing was done.', done_at=? WHERE status='pending' AND created_at < ?").bind(now, now - EXPIRE_SECONDS),
    env.DB.prepare("UPDATE requests SET status='failed', result='The bot started this but never confirmed it. Check Discord before trying again.', done_at=? WHERE status='sent' AND sent_at < ?").bind(now, now - SENT_TIMEOUT),
    env.DB.prepare("DELETE FROM requests WHERE created_at < ? AND status IN ('done','failed')").bind(now - KEEP_SECONDS),
  ]);
  const { results } = await env.DB.prepare(
    "SELECT id, kind, user_id, user_name, payload FROM requests WHERE status='pending' ORDER BY created_at LIMIT 10"
  ).all();
  const out = [];
  for (const r of results) {
    // claimed one at a time: if two polls overlap, only one of them gets the row
    const mark = await env.DB.prepare("UPDATE requests SET status='sent', sent_at=? WHERE id=? AND status='pending'").bind(now, r.id).run();
    if (mark.meta && mark.meta.changes === 0) continue;
    let payload = {};
    try { payload = JSON.parse(r.payload); } catch { /* leave empty */ }
    out.push({ id: r.id, kind: r.kind, user_id: r.user_id, user_name: r.user_name, payload });
  }
  return json({ requests: out });
}
