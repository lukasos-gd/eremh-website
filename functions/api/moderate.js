// POST /api/moderate {roblox_id, punishment, reason} -> asks the bot to post the official moderation embed (staff only).
// The bot decides who may moderate (the same roles as /moderate), so being "staff" on the site is not enough by itself.
import { json, fail } from "../../lib/http.js";
import { requireStaff } from "../../lib/auth.js";
import { checkPost, readJson, cleanText } from "../../lib/guard.js";
import { addRequest } from "../../lib/queue.js";

export async function onRequestPost({ request, env }) {
  const bad = checkPost(request);
  if (bad) return bad;
  const { session, response } = await requireStaff(request, env);
  if (response) return response;
  const body = await readJson(request);
  if (!body) return fail(400, "Invalid request.");
  const robloxId = typeof body.roblox_id === "string" ? body.roblox_id.trim() : "";
  const reason = cleanText(body.reason, 500);
  if (!/^\d{1,15}$/.test(robloxId)) return fail(400, "Look the player up first.");
  if (!["warning", "kick", "ban"].includes(body.punishment)) return fail(400, "Pick warning, kick or ban.");
  if (!reason) return fail(400, "Give a proper reason.");
  const id = await addRequest(env, session, "moderation", { roblox_id: robloxId, punishment: body.punishment, reason });
  if (!id) return fail(429, "You already have requests waiting. Give them a moment.");
  return json({ id });
}
