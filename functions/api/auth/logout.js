// POST /api/auth/logout
import { json } from "../../../lib/http.js";
import { clearSessionCookie } from "../../../lib/session.js";

export async function onRequestPost({ request }) {
  return json({ ok: true }, 200, { "set-cookie": clearSessionCookie(request) });
}
