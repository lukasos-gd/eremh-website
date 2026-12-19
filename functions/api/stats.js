// GET /api/stats -> numbers built from the session info sheets (staff only).
import { json } from "../../lib/http.js";
import { requireStaff } from "../../lib/auth.js";

export async function onRequestGet({ request, env }) {
  const { response } = await requireStaff(request, env);
  if (response) return response;

  const totals = await env.DB.prepare(
    `SELECT COUNT(*) AS sessions, AVG(max_players) AS avgPlayers, MAX(max_players) AS peakPlayers,
            AVG(ended_at - started_at) AS avgDuration, AVG(moderators) AS avgModerators,
            COALESCE(SUM(warns),0) AS warns, COALESCE(SUM(kicks),0) AS kicks, COALESCE(SUM(bans),0) AS bans
     FROM sessions`
  ).first();
  const recent = await env.DB.prepare(
    `SELECT id, kind, host_name, started_at, ended_at, max_players, moderators, warns, kicks, bans, notes
     FROM sessions ORDER BY started_at DESC LIMIT 20`
  ).all();
  const hosts = await env.DB.prepare(
    "SELECT host_name, COUNT(*) AS sessions FROM sessions GROUP BY host_id ORDER BY sessions DESC, host_name LIMIT 5"
  ).all();
  return json({ totals, recent: recent.results, topHosts: hosts.results });
}
