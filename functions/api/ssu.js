// GET  /api/ssu -> which sessions are running right now (SSU only, never cached).
// POST /api/ssu {action:"start"|"vote"|"end", kind, note?, votes_required?, when?} -> asks the bot to do it (SSU only).
import { json, fail } from "../../lib/http.js";
import { requireSsu } from "../../lib/auth.js";
import { checkPost, readJson, cleanText } from "../../lib/guard.js";
import { addRequest } from "../../lib/queue.js";

const KINDS = ["normal", "snowball", "christmas"];

export async function onRequestGet({ request, env }) {
  const { response } = await requireSsu(request, env);
  if (response) return response;
  const since = Math.floor(Date.now() / 1000) - 30 * 60;
  const { results } = await env.DB.prepare("SELECT kind, host_name, started_at FROM live WHERE updated_at > ? ORDER BY started_at").bind(since).all();
  return json({ live: results }, 200, { "cache-control": "no-store" });
}

export async function onRequestPost({ request, env }) {
  const bad = checkPost(request);
  if (bad) return bad;
  const { session, response } = await requireSsu(request, env);
  if (response) return response;
  const body = await readJson(request);
  if (!body || !KINDS.includes(body.kind) || !["start", "vote", "end"].includes(body.action)) return fail(400, "Invalid request.");
  const payload = { action: body.action, kind: body.kind };
  if (body.action === "start") payload.note = cleanText(body.note, 200);
  if (body.action === "vote") {
    if (!Number.isInteger(body.votes_required) || body.votes_required < 1 || body.votes_required > 1000) return fail(400, "Votes required must be a number from 1 to 1000.");
    payload.votes_required = body.votes_required;
    payload.when = cleanText(body.when, 100);
  }
  const id = await addRequest(env, session, "session", payload);
  if (!id) return fail(429, "You already have requests waiting. Give them a moment.");
  return json({ id });
}
