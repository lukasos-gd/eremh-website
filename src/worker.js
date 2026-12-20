// Entry point when the site runs as a Cloudflare *Worker* (a *.workers.dev address).
// It does what Cloudflare Pages does with the functions/ folder: send /api/... to the same handlers.
// Everything that isn't an API route is served from public/ by the assets binding.
import * as me from "../functions/api/me.js";
import * as leaderboard from "../functions/api/leaderboard.js";
import * as moderations from "../functions/api/moderations.js";
import * as stats from "../functions/api/stats.js";
import * as live from "../functions/api/live.js";
import * as sessions from "../functions/api/sessions.js";
import * as ingest from "../functions/api/ingest.js";
import * as login from "../functions/api/auth/login.js";
import * as callback from "../functions/api/auth/callback.js";
import * as logout from "../functions/api/auth/logout.js";

const ROUTES = {
  "/api/me": me,
  "/api/leaderboard": leaderboard,
  "/api/moderations": moderations,
  "/api/stats": stats,
  "/api/live": live,
  "/api/sessions": sessions,
  "/api/ingest": ingest,
  "/api/auth/login": login,
  "/api/auth/callback": callback,
  "/api/auth/logout": logout,
};

const jsonError = (status, message) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const route = ROUTES[url.pathname];
    if (!route) {
      if (url.pathname.startsWith("/api/")) return jsonError(404, "Not found.");
      return env.ASSETS.fetch(request);
    }
    const method = request.method === "HEAD" ? "Get" : request.method[0] + request.method.slice(1).toLowerCase();
    const handler = route["onRequest" + method] || route.onRequest;
    if (!handler) return jsonError(405, "Method not allowed.");
    try {
      return await handler({ request, env });
    } catch (e) {
      console.error("API error on", url.pathname, e);
      return jsonError(500, "Something went wrong on the server.");
    }
  },
};
