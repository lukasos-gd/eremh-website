// POST /api/tickets/close {channel_id, reason} -> asks the bot to close a ticket (staff only).
import { json, fail } from "../../../lib/http.js";
import { requireStaff } from "../../../lib/auth.js";
import { checkPost, readJson, cleanText } from "../../../lib/guard.js";
import { idStr } from "../../../lib/validate.js";
import { addRequest } from "../../../lib/queue.js";

export async function onRequestPost({ request, env }) {
  const bad = checkPost(request);
  if (bad) return bad;
  const { session, response } = await requireStaff(request, env);
  if (response) return response;
  const body = await readJson(request);
  const channel = body && idStr(body.channel_id);
  const reason = body ? cleanText(body.reason, 1000) : "";
  if (!channel) return fail(400, "Invalid ticket.");
  if (!reason) return fail(400, "Write a reason for closing it.");
  const ticket = await env.DB.prepare("SELECT channel_id FROM tickets WHERE channel_id = ?").bind(channel).first();
  if (!ticket) return fail(404, "That ticket isn't open any more.");
  const id = await addRequest(env, session, "ticket_close", { channel_id: channel, reason });
  if (!id) return fail(429, "You already have requests waiting. Give them a moment.");
  return json({ id });
}
