// GET /api/roblox?name= -> a Roblox player's public details for the moderation preview (staff only).
import { json, fail } from "../../lib/http.js";
import { requireStaff } from "../../lib/auth.js";

const NAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const PROFILE_RE = /roblox\.com\/(?:[a-z]{2}\/)?users\/(\d{1,15})/i;

/** What was typed -> {id} for a user ID or profile link, {name} for a username, or null. */
function parseTarget(raw) {
  const t = raw.trim().replace(/^@/, "");
  const link = PROFILE_RE.exec(t);
  if (link) return { id: link[1] };
  if (/^\d{4,15}$/.test(t)) return { id: t };
  if (NAME_RE.test(t)) return { name: t };
  return null;
}

async function getJson(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
  if (res.status === 400 || res.status === 404) { const e = new Error("not found"); e.notFound = true; throw e; }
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
  const raw = (new URL(request.url).searchParams.get("name") || "").slice(0, 200);
  const target = parseTarget(raw);
  if (!target) return fail(400, "That isn't a valid Roblox username (3-20 letters, numbers or underscores). You can also paste a user ID or a profile link.");
  let id, hit = {};
  if (target.id) id = target.id;
  else {
    // exact match on the username as typed (Roblox treats capitals as the same name, there is only ever one account)
    let found;
    try {
      found = await getJson("https://users.roblox.com/v1/usernames/users", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ usernames: [target.name], excludeBannedUsers: false }),
      });
    } catch { return fail(502, "Couldn't reach Roblox right now. Try again in a bit."); }
    hit = (found.data || [])[0];
    if (!hit) return fail(404, `Couldn't find a Roblox user with the exact username ${target.name}. If you mean someone else, paste their profile link or user ID.`);
    id = String(hit.id);
  }
  let details;
  try { details = await getJson(`https://users.roblox.com/v1/users/${id}`); }
  catch (e) { return e.notFound ? fail(404, "Couldn't find a Roblox account with that user ID.") : fail(502, "Couldn't reach Roblox right now. Try again in a bit."); }
  const [avatar, headshot] = await Promise.all([thumb("avatar", id, "420x420"), thumb("avatar-headshot", id, "48x48")]);
  const created = Date.parse(details.created || "");
  const warnings = await env.DB.prepare("SELECT COUNT(*) AS n FROM moderations WHERE roblox_id = ? AND punishment = 'warning'").bind(id).first();
  return json({
    id, name: details.name || hit.name || target.name || id, display_name: details.displayName || hit.displayName || details.name || id,
    banned: Boolean(details.isBanned), by: target.id ? "id" : "name",
    created: Number.isFinite(created) ? Math.floor(created / 1000) : null, avatar, headshot, warnings: warnings.n,
  });
}
