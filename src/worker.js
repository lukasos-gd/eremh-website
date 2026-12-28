// Entry point when the site runs as a Cloudflare *Worker* (a *.workers.dev address).
// It does what Cloudflare Pages does with the functions/ folder: send /api/... to the same handlers.
// Everything that isn't an API route is served from public/ by the assets binding.
import * as me from "../functions/api/me.js";
import * as leaderboard from "../functions/api/leaderboard.js";
import * as moderations from "../functions/api/moderations.js";
import * as stats from "../functions/api/stats.js";
import * as live from "../functions/api/live.js";
import * as sessions from "../functions/api/sessions.js";
import * as roblox from "../functions/api/roblox.js";
import * as moderate from "../functions/api/moderate.js";
import * as requestStatus from "../functions/api/request.js";
import * as ticketsList from "../functions/api/tickets/index.js";
import * as ticketsForms from "../functions/api/tickets/forms.js";
import * as ticketsOpen from "../functions/api/tickets/open.js";
import * as ticketsClose from "../functions/api/tickets/close.js";
import * as appsIndex from "../functions/api/applications/index.js";
import * as appsApply from "../functions/api/applications/apply.js";
import * as hrApplications from "../functions/api/hr/applications.js";
import * as hrDecide from "../functions/api/hr/decide.js";
import * as hrAdd from "../functions/api/hr/add.js";
import * as hrForms from "../functions/api/hr/forms.js";
import * as hrWebhook from "../functions/api/hr/webhook.js";
import * as ssu from "../functions/api/ssu.js";
import * as botPending from "../functions/api/bot/pending.js";
import * as botResult from "../functions/api/bot/result.js";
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
  "/api/roblox": roblox,
  "/api/moderate": moderate,
  "/api/request": requestStatus,
  "/api/tickets": ticketsList,
  "/api/tickets/forms": ticketsForms,
  "/api/tickets/open": ticketsOpen,
  "/api/tickets/close": ticketsClose,
  "/api/applications": appsIndex,
  "/api/applications/apply": appsApply,
  "/api/hr/applications": hrApplications,
  "/api/hr/decide": hrDecide,
  "/api/hr/add": hrAdd,
  "/api/hr/forms": hrForms,
  "/api/hr/webhook": hrWebhook,
  "/api/ssu": ssu,
  "/api/bot/pending": botPending,
  "/api/bot/result": botResult,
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

// A person opening a page gets a styled error page; the site's own fetch() calls keep getting JSON.
const ERROR_PAGES = [401, 403, 404, 500];
const wantsPage = (request) =>
  (request.method === "GET" || request.method === "HEAD") && (request.headers.get("accept") || "").includes("text/html");

async function errorPage(request, env, response) {
  const name = ERROR_PAGES.includes(response.status) ? response.status : "error";
  try {
    // asked for without .html: the assets binding redirects /404.html to /404
    const page = await env.ASSETS.fetch(new Request(new URL("/" + name, request.url)));
    if (!page.ok) return response;
    const headers = new Headers(page.headers);
    headers.set("cache-control", "no-store");
    headers.delete("etag");
    return new Response(request.method === "HEAD" ? null : page.body, { status: response.status, headers });
  } catch (e) {
    console.error("Error page failed", e);
    return response;
  }
}

async function handle(request, env) {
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
}

export default {
  async fetch(request, env) {
    let response;
    try {
      response = await handle(request, env);
    } catch (e) {
      console.error("Error on", request.url, e);
      response = jsonError(500, "Something went wrong on the server.");
    }
    return response.status >= 400 && wantsPage(request) ? errorPage(request, env, response) : response;
  },
};
