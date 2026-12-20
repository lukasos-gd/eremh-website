// GET /api/moderations?q=&offset= -> moderation log (staff only).
import { json } from "../../lib/http.js";
import { requireStaff } from "../../lib/auth.js";

const PAGE = 25;

export async function onRequestGet({ request, env }) {
  const { response } = await requireStaff(request, env);
  if (response) return response;

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 40);
  const offset = Math.min(5000, Math.max(0, parseInt(url.searchParams.get("offset") || "0", 10) || 0));

  let where = "";
  let binds = [];
  if (q) {
    const like = "%" + q.replace(/[\\%_]/g, (m) => "\\" + m) + "%";
    where = "WHERE (roblox_name LIKE ? ESCAPE '\\' OR moderator_name LIKE ? ESCAPE '\\' OR roblox_id = ? OR case_id = ?)";
    binds = [like, like, q, q];
  }
  const { results } = await env.DB.prepare(
    `SELECT case_id, roblox_id, roblox_name, punishment, warning_number, reason, moderator_id, moderator_name, created_at
     FROM moderations ${where} ORDER BY created_at DESC, case_id DESC LIMIT ? OFFSET ?`
  ).bind(...binds, PAGE + 1, offset).all();

  const rows = results.slice(0, PAGE);
  let player = null;
  if (q && rows.length && rows.every((r) => r.roblox_id === rows[0].roblox_id)) {
    const { results: counts } = await env.DB.prepare(
      "SELECT punishment, COUNT(*) AS c FROM moderations WHERE roblox_id = ? GROUP BY punishment"
    ).bind(rows[0].roblox_id).all();
    const by = Object.fromEntries(counts.map((c) => [c.punishment, c.c]));
    player = { id: rows[0].roblox_id, name: rows[0].roblox_name, warnings: by.warning || 0, kicks: by.kick || 0, bans: by.ban || 0 };
  }
  return json({ rows, hasMore: results.length > PAGE, nextOffset: offset + PAGE, player });
}
