// GET /api/roblox?name= -> a Roblox player's public details for the moderation preview (staff only).
import { json, fail } from "../../lib/http.js";
import { requireStaff } from "../../lib/auth.js";

const NAME_RE = /^[A-Za-z0-9_]{3,20}$/;

async function getJson(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(url + " answered " + res.status);
  return res.json();
}
async function thumb(kind, id, size) {
  try {
    const d = await getJson(`https://thumbnails.roblox.com/v1/users/${kind}?userIds=${id}&size=${size}&format=Png&isCircular=false`);
    const e = (d.data || [])[0];
    return e && e.state === "Completed" && /^https:\/\/[a-z0-9.-]*rbxcdn\.com\//.test(e.imageUrl || "") ? e.imageUrl : null;
  } catch { return null; }          // pictures are a bonus
}

export async function onRequestGet({ request, env }) {
  const { response } = await requireStaff(request, env);
  if (response) return response;
  const name = (new URL(request.url).searchParams.get("name") || "").trim().replace(/^@/, "");
  if (!NAME_RE.test(name)) return fail(400, "That isn't a valid Roblox username (3-20 letters, numbers or underscores).");
  let found;
  try {
    found = await getJson("https://users.roblox.com/v1/usernames/users", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ usernames: [name], excludeBannedUsers: false }),
    });
  } catch { return fail(502, "Couldn't reach Roblox right now. Try again in a bit."); }
  const hit = (found.data || [])[0];
  if (!hit) return fail(404, `Couldn't find a Roblox user named ${name}.`);
  const id = String(hit.id);
  let details;
  try { details = await getJson(`https://users.roblox.com/v1/users/${id}`); } catch { return fail(502, "Couldn't reach Roblox right now. Try again in a bit."); }
  const [avatar, headshot] = await Promise.all([thumb("avatar", id, "420x420"), thumb("avatar-headshot", id, "48x48")]);
  const created = Date.parse(details.created || "");
  const warnings = await env.DB.prepare("SELECT COUNT(*) AS n FROM moderations WHERE roblox_id = ? AND punishment = 'warning'").bind(id).first();
  return json({
    id, name: details.name || hit.name || name, display_name: details.displayName || hit.displayName || name,
    created: Number.isFinite(created) ? Math.floor(created / 1000) : null, avatar, headshot, warnings: warnings.n,
  });
}
