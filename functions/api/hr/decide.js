// POST /api/hr/decide {id, status: "accepted"|"denied", reason} -> asks the bot to decide an application (HR only).
import { json, fail } from "../../../lib/http.js";
import { requireHr } from "../../../lib/auth.js";
import { checkPost, readJson, cleanText } from "../../../lib/guard.js";
import { addRequest } from "../../../lib/queue.js";

export async function onRequestPost({ request, env }) {
  const bad = checkPost(request);
  if (bad) return bad;
  const { session, response } = await requireHr(request, env);
  if (response) return response;
  const body = await readJson(request);
  const id = body && Number.isInteger(body.id) && body.id > 0 ? body.id : null;
  const reason = body ? cleanText(body.reason, 1000) : "";
  if (!id || !body || !["accepted", "denied"].includes(body.status)) return fail(400, "Invalid decision.");
  if (!reason) return fail(400, "Write a reason. The applicant gets it in their DMs.");
  const app = await env.DB.prepare("SELECT status FROM applications WHERE id = ?").bind(id).first();
  if (!app) return fail(404, "That application isn't there any more.");
  if (app.status !== "pending") return fail(409, "That application has already been decided.");
  const rid = await addRequest(env, session, "app_decide", { id, status: body.status, reason });
  if (!rid) return fail(429, "You already have requests waiting. Give them a moment.");
  return json({ id: rid });
}
