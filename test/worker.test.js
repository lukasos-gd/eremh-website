// The Worker entry must send /api/* to the handlers and everything else to the static files.
import assert from "node:assert/strict";
import worker from "../src/worker.js";

const assets = []; const ASSETS = { fetch: async (req) => { assets.push(new URL(req.url).pathname); return new Response("static"); } };
const env = { ASSETS, SESSION_SECRET: "x".repeat(40), INGEST_SECRET: "s" };
const go = (path, init) => worker.fetch(new Request("https://eremh.lukasos.workers.dev" + path, init), env);

let r = await go("/api/me"); assert.equal(r.status, 200); assert.deepEqual(await r.json(), { loggedIn: false });
r = await go("/api/me", { method: "HEAD" }); assert.equal(r.status, 200);
r = await go("/api/ingest"); assert.equal(r.status, 405);                       // ingest is POST-only
r = await go("/api/ingest", { method: "POST", body: "{}" }); assert.equal(r.status, 401);
r = await go("/api/auth/login"); assert.equal(r.status, 500);                   // no Discord settings in this fake env -> clear error, not a crash
r = await go("/api/auth/logout", { method: "POST" }); assert.match(r.headers.get("set-cookie"), /Max-Age=0/);
r = await go("/api/nothing"); assert.equal(r.status, 404); assert.equal((await r.json()).error, "Not found.");
r = await go("/api/leaderboard"); assert.equal(r.status, 401);
r = await go("/dashboard.html"); assert.equal(await r.text(), "static"); assert.deepEqual(assets, ["/dashboard.html"]);
r = await worker.fetch(new Request("https://x.dev/api/moderations", { headers: {} }), { ...env, DB: { prepare() { throw new Error("db down"); } } });
assert.equal(r.status, 401);                                                     // auth is checked before the database is touched
for (const [path, status] of [["/api/tickets/forms", 200], ["/api/tickets", 401], ["/api/roblox?name=abc", 401], ["/api/request?id=x", 401], ["/api/applications", 401], ["/api/ssu", 401], ["/api/hr/applications", 401], ["/api/hr/forms", 401], ["/api/bot/pending", 401]]) {
  r = await go(path); assert.equal(r.status, status, path);
}
for (const path of ["/api/hr/decide", "/api/hr/add", "/api/applications/apply", "/api/moderate", "/api/tickets/open", "/api/tickets/close"]) { r = await go(path); assert.equal(r.status, 405, path); }   // POST only
r = await go("/api/bot/result", { method: "POST", body: "{}" }); assert.equal(r.status, 401);
console.log("worker entry ok");
