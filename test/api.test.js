// Runs every API route against a SQLite stand-in for D1 and a fake Discord. No network, no Cloudflare account needed:
//   node --no-warnings test/api.test.js
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

import { onRequestGet as login } from "../functions/api/auth/login.js";
import { onRequestGet as callback } from "../functions/api/auth/callback.js";
import { onRequestPost as logout } from "../functions/api/auth/logout.js";
import { onRequestGet as me } from "../functions/api/me.js";
import { onRequestGet as leaderboard } from "../functions/api/leaderboard.js";
import { onRequestGet as moderations } from "../functions/api/moderations.js";
import { onRequestGet as stats } from "../functions/api/stats.js";
import { onRequestPost as ingest } from "../functions/api/ingest.js";
import { onRequestGet as robloxApi } from "../functions/api/roblox.js";
import { onRequestPost as moderateApi } from "../functions/api/moderate.js";
import { onRequestGet as requestApi } from "../functions/api/request.js";
import { onRequestGet as ticketsApi } from "../functions/api/tickets/index.js";
import { onRequestGet as formsApi } from "../functions/api/tickets/forms.js";
import { onRequestPost as ticketOpenApi } from "../functions/api/tickets/open.js";
import { onRequestPost as ticketCloseApi } from "../functions/api/tickets/close.js";
import { onRequestGet as botPending } from "../functions/api/bot/pending.js";
import { onRequestPost as botResult } from "../functions/api/bot/result.js";
import { onRequestGet as liveApi } from "../functions/api/live.js";
import { onRequestGet as sessionsApi } from "../functions/api/sessions.js";
import { onRequestGet as appsApi } from "../functions/api/applications/index.js";
import { onRequestPost as appApplyApi } from "../functions/api/applications/apply.js";
import { onRequestGet as hrAppsApi } from "../functions/api/hr/applications.js";
import { onRequestPost as hrDecideApi } from "../functions/api/hr/decide.js";
import { onRequestPost as hrAddApi } from "../functions/api/hr/add.js";
import { onRequestGet as hrFormsGet, onRequestPost as hrFormsPost } from "../functions/api/hr/forms.js";
import { hasHrRole, hasSsuRole } from "../lib/auth.js";
import { onRequestGet as ssuGet, onRequestPost as ssuPost } from "../functions/api/ssu.js";
import { createSessionCookie, readSession, SESSION_COOKIE } from "../lib/session.js";

// ---- D1 stand-in ----
const sqlite = new DatabaseSync(":memory:");
sqlite.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
class Stmt {
  constructor(sql) { this.sql = sql; this.args = []; }
  bind(...a) { this.args = a; return this; }
  async all() { return { results: sqlite.prepare(this.sql).all(...this.args) }; }
  async first() { return sqlite.prepare(this.sql).get(...this.args) ?? null; }
  async run() { sqlite.prepare(this.sql).run(...this.args); return { success: true }; }
}
const DB = { prepare: (sql) => new Stmt(sql), async batch(stmts) { sqlite.exec("BEGIN"); try { for (const s of stmts) await s.run(); sqlite.exec("COMMIT"); } catch (e) { sqlite.exec("ROLLBACK"); throw e; } } };

const env = { DB, DISCORD_CLIENT_ID: "111", DISCORD_CLIENT_SECRET: "shh", DISCORD_GUILD_ID: "999", SESSION_SECRET: "x".repeat(40),
  INGEST_SECRET: "ingest-secret", STAFF_ROLE_IDS: "500, 501" };
const call = (fn, path, { method = "GET", headers = {}, body, e = env } = {}) =>
  fn({ request: new Request("https://eremh.pages.dev" + path, { method, headers, body }), env: e });
const cookieOf = (res, name) => (res.headers.getSetCookie().find((c) => c.startsWith(name + "=")) || "").split(";")[0];
const asUser = async (uid, name, staff, hr = false, ssu = false) => {
  const c = await createSessionCookie(new Request("https://x.dev/"), env, { uid, name, avatar: null, staff, hr, ssu });
  return { cookie: c.split(";")[0] };
};
const ingestBody = (o) => JSON.stringify(o);
const auth = { authorization: "Bearer ingest-secret" };

// ---- ingest ----
let r = await call(ingest, "/api/ingest", { method: "POST", body: "{}" });                                   assert.equal(r.status, 401);
r = await call(ingest, "/api/ingest", { method: "POST", headers: { authorization: "Bearer nope" }, body: "{}" }); assert.equal(r.status, 401);
r = await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: "{oops" });                      assert.equal(r.status, 400);
r = await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: "{}", e: { ...env, INGEST_SECRET: "" } }); assert.equal(r.status, 500);
r = await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: "x".repeat(700000) });          assert.equal(r.status, 413);

const T = 1_800_000_000;
const mods = [
  { case_id: "1582094990656410479", roblox_id: "11096453703", roblox_name: "swiftalt2", punishment: "warning", warning_number: 1, reason: "rdming in safe zone", moderator_id: "1378983256619221134", moderator_name: "soundsluca", created_at: T },
  { case_id: "1582094990656410480", roblox_id: "11096453703", roblox_name: "swiftalt2", punishment: "ban", warning_number: null, reason: "exploiting <b>x</b>", moderator_id: "1378983256619221134", moderator_name: "soundsluca", created_at: T + 60 },
  { case_id: "3", roblox_id: "222", roblox_name: "other_guy", punishment: "kick", reason: "100% toxic_chat", moderator_id: "5", moderator_name: "Ana", created_at: T + 120 },
  { case_id: "bad", roblox_id: "1", roblox_name: "x", punishment: "warning", reason: "x", moderator_id: "5", moderator_name: "x", created_at: T },       // bad id -> skipped
  { case_id: "9", roblox_id: "1", roblox_name: "x", punishment: "explode", reason: "x", moderator_id: "5", moderator_name: "x", created_at: T },        // bad punishment -> skipped
];
const sessions = [
  { id: 1, kind: "normal", host_id: "7", host_name: "Host A", started_at: T, ended_at: T + 7200, max_players: 30, moderators: 3, warns: 4, kicks: 1, bans: 0, notes: "ok" },
  { id: 2, kind: "snowball", host_id: "7", host_name: "Host A", started_at: T + 9000, ended_at: T + 9600, max_players: 10, moderators: 1, warns: 0, kicks: 0, bans: 1 },
  { id: 3, kind: "normal", host_id: "8", host_name: "Host B", started_at: T + 20000, ended_at: T + 10, max_players: 1, moderators: 1, warns: 0, kicks: 0, bans: 0 },   // ends before it starts -> skipped
];
const balances = [
  { user_id: "10", name: "Rich", wallet: 500, bank: 9500 }, { user_id: "11", name: "Mid", wallet: 1000, bank: 0 },
  { user_id: "12", name: "Poor", wallet: 5, bank: 0 }, { user_id: "bad", name: "x", wallet: 1, bank: 1 },
];
r = await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ moderations: mods, sessions, balances }) });
let j = await r.json();
assert.deepEqual(j, { ok: true, moderations: 3, sessions: 2, balances: 3, skipped: 4 });
await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ moderations: [{ ...mods[0], reason: "edited" }], balances: [{ user_id: "12", name: "Poor", wallet: 50, bank: 0 }] }) });
assert.equal(sqlite.prepare("SELECT COUNT(*) c FROM moderations").get().c, 3);                                // upsert, no duplicate
assert.equal(sqlite.prepare("SELECT reason FROM moderations WHERE case_id='1582094990656410479'").get().reason, "edited");
assert.equal(sqlite.prepare("SELECT case_id FROM moderations ORDER BY created_at LIMIT 1").get().case_id, "1582094990656410479");   // big id kept exactly
const many = Array.from({ length: 60 }, (_, i) => ({ user_id: String(1000 + i), name: "n" + i, wallet: i, bank: 0 }));
j = await (await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ balances: many }) })).json();
assert.equal(j.balances, 40);                                                                                   // list is capped per request
sqlite.exec("DELETE FROM balances WHERE CAST(user_id AS INTEGER) >= 1000");
console.log("ingest ok");

// ---- session cookie ----
const staff = await asUser("20", "Staffer", true), plain = await asUser("21", "Plain", false);
let s = await readSession(new Request("https://x.dev/", { headers: { cookie: staff.cookie } }), env);
assert.deepEqual(s, { uid: "20", name: "Staffer", avatar: null, staff: true, hr: false, ssu: false });
const tampered = staff.cookie.replace(/\.[^.]+$/, ".AAAA");
assert.equal(await readSession(new Request("https://x.dev/", { headers: { cookie: tampered } }), env), null);
const forged = `${SESSION_COOKIE}=${btoa(JSON.stringify({ uid: "1", staff: true, exp: 9e9 })).replace(/=/g, "")}.${staff.cookie.split(".").pop()}`;
assert.equal(await readSession(new Request("https://x.dev/", { headers: { cookie: forged } }), env), null);
assert.equal(await readSession(new Request("https://x.dev/", { headers: { cookie: staff.cookie } }), { ...env, SESSION_SECRET: "y".repeat(40) }), null);   // other secret
const realNow = Date.now; Date.now = () => realNow() + 7 * 3600 * 1000;
assert.equal(await readSession(new Request("https://x.dev/", { headers: { cookie: staff.cookie } }), env), null);   // expired after 6h
Date.now = realNow;
const c = await createSessionCookie(new Request("https://x.dev/"), env, { uid: "1" });
assert.match(c, /HttpOnly/); assert.match(c, /Secure/); assert.match(c, /SameSite=Lax/);
assert.doesNotMatch(await createSessionCookie(new Request("http://localhost:8788/"), env, { uid: "1" }), /Secure/);
console.log("session ok");

// ---- login flow with a fake Discord ----
r = await call(login, "/api/auth/login");
assert.equal(r.status, 302);
const loc = new URL(r.headers.get("location"));
assert.equal(loc.origin + loc.pathname, "https://discord.com/oauth2/authorize");
assert.equal(loc.searchParams.get("client_id"), "111"); assert.equal(loc.searchParams.get("scope"), "identify guilds.members.read");
assert.equal(loc.searchParams.get("redirect_uri"), "https://eremh.pages.dev/api/auth/callback");
const state = loc.searchParams.get("state"); assert.equal(cookieOf(r, "eremh_state"), "eremh_state=" + state);
r = await call(login, "/api/auth/login", { e: { ...env, DISCORD_CLIENT_ID: "" } }); assert.equal(r.status, 500);

let discord = {};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  discord.calls = (discord.calls || []).concat(url);
  if (url.endsWith("/oauth2/token")) {
    const p = new URLSearchParams(init.body);
    assert.equal(p.get("client_secret"), "shh"); assert.equal(p.get("redirect_uri"), "https://eremh.pages.dev/api/auth/callback");
    return discord.tokenFail ? new Response("{}", { status: 400 }) : Response.json({ access_token: "tok" });
  }
  if (url.endsWith("/guilds/999/member")) {
    assert.equal(init.headers.authorization, "Bearer tok");
    if (discord.status) return new Response("{}", { status: discord.status });
    return Response.json({ nick: discord.nick ?? null, roles: discord.roles, user: { id: "123456789012345678", username: "sluca", global_name: "Luca", avatar: "abc" } });
  }
  throw new Error("unexpected fetch " + url);
};
const cb = (qs, cookie) => call(callback, "/api/auth/callback?" + qs, { headers: cookie ? { cookie } : {} });
discord = { roles: ["1", "501"], nick: "Nick" };
r = await cb(`code=c&state=${state}`, `eremh_state=${state}`);
assert.equal(r.status, 302); assert.equal(r.headers.get("location"), "/dashboard.html");
s = await readSession(new Request("https://x.dev/", { headers: { cookie: cookieOf(r, SESSION_COOKIE) } }), env);
assert.deepEqual(s, { uid: "123456789012345678", name: "Nick", avatar: "abc", staff: true, hr: false, ssu: false });
assert.match(r.headers.getSetCookie().join("|"), /eremh_state=;.*Max-Age=0/);
discord = { roles: ["1", "2"] };
r = await cb(`code=c&state=${state}`, `eremh_state=${state}`);
s = await readSession(new Request("https://x.dev/", { headers: { cookie: cookieOf(r, SESSION_COOKIE) } }), env);
assert.deepEqual([s.name, s.staff], ["Luca", false]);                                                         // no nick -> global name; no staff role
discord = { status: 404 }; r = await cb(`code=c&state=${state}`, `eremh_state=${state}`); assert.equal(r.headers.get("location"), "/dashboard.html?error=not_member"); assert.equal(cookieOf(r, SESSION_COOKIE), "");
discord = { roles: [], tokenFail: true }; r = await cb(`code=c&state=${state}`, `eremh_state=${state}`); assert.equal(r.headers.get("location"), "/dashboard.html?error=failed");
discord = { roles: [] }; r = await cb(`code=c&state=WRONG`, `eremh_state=${state}`); assert.equal(r.headers.get("location"), "/dashboard.html?error=failed");
r = await cb(`code=c&state=${state}`); assert.equal(r.headers.get("location"), "/dashboard.html?error=failed");   // no state cookie
r = await cb(`error=access_denied&state=${state}`, `eremh_state=${state}`); assert.equal(r.headers.get("location"), "/dashboard.html?error=denied");
discord = { status: 500 }; r = await cb(`code=c&state=${state}`, `eremh_state=${state}`); assert.equal(r.headers.get("location"), "/dashboard.html?error=failed");
globalThis.fetch = realFetch;
r = await call(logout, "/api/auth/logout", { method: "POST" }); assert.match(r.headers.get("set-cookie"), /Max-Age=0/);
console.log("login ok");

// ---- me / leaderboard ----
r = await call(me, "/api/me"); assert.deepEqual(await r.json(), { loggedIn: false });
const rich = await asUser("10", "Rich", false);
j = await (await call(me, "/api/me", { headers: rich })).json();
assert.deepEqual([j.loggedIn, j.user.name, j.staff, j.balance.total, j.balance.rank], [true, "Rich", false, 10000, 1]);
assert.match(j.user.avatar, /cdn\.discordapp\.com\/embed\/avatars\/\d\.png/);
j = await (await call(me, "/api/me", { headers: await asUser("12", "Poor", false) })).json(); assert.deepEqual([j.balance.total, j.balance.rank], [50, 3]);
j = await (await call(me, "/api/me", { headers: plain })).json(); assert.equal(j.balance, null);                 // never used the economy
r = await call(leaderboard, "/api/leaderboard"); assert.equal(r.status, 401);
j = await (await call(leaderboard, "/api/leaderboard", { headers: plain })).json();
assert.deepEqual(j.rows.map((x) => [x.rank, x.name, x.total]), [[1, "Rich", 10000], [2, "Mid", 1000], [3, "Poor", 50]]);
sqlite.prepare("UPDATE balances SET updated_at = 1 WHERE user_id = '11'").run();                                  // stale = left the server
j = await (await call(leaderboard, "/api/leaderboard", { headers: plain })).json(); assert.deepEqual(j.rows.map((x) => x.name), ["Rich", "Poor"]);
console.log("me/leaderboard ok");

// ---- moderation log + stats ----
r = await call(moderations, "/api/moderations"); assert.equal(r.status, 401);
r = await call(moderations, "/api/moderations", { headers: plain }); assert.equal(r.status, 403);
j = await (await call(moderations, "/api/moderations", { headers: staff })).json();
assert.deepEqual(j.rows.map((x) => x.case_id), ["3", "1582094990656410480", "1582094990656410479"]); assert.equal(j.player, null); assert.equal(j.hasMore, false);
j = await (await call(moderations, "/api/moderations?q=swift", { headers: staff })).json();
assert.equal(j.rows.length, 2); assert.deepEqual(j.player, { id: "11096453703", name: "swiftalt2", warnings: 1, kicks: 0, bans: 1 });
j = await (await call(moderations, "/api/moderations?q=11096453703", { headers: staff })).json(); assert.equal(j.rows.length, 2);
j = await (await call(moderations, "/api/moderations?q=1582094990656410480", { headers: staff })).json(); assert.equal(j.rows.length, 1);
j = await (await call(moderations, "/api/moderations?q=%25", { headers: staff })).json(); assert.equal(j.rows.length, 0);       // a literal % is not a wildcard
j = await (await call(moderations, "/api/moderations?q=_", { headers: staff })).json(); assert.equal(j.rows.length, 1);       // only other_guy has an underscore
j = await (await call(moderations, "/api/moderations?q=soundsluca", { headers: staff })).json(); assert.equal(j.rows.length, 2);
j = await (await call(moderations, "/api/moderations?q=nobody", { headers: staff })).json(); assert.deepEqual([j.rows.length, j.player], [0, null]);
j = await (await call(moderations, "/api/moderations?q=%27%20OR%201%3D1%20--", { headers: staff })).json(); assert.equal(j.rows.length, 0);   // SQL injection attempt
sqlite.exec("DELETE FROM moderations WHERE case_id NOT IN ('1','2')");
for (let i = 0; i < 30; i++) sqlite.prepare("INSERT INTO moderations VALUES (?,?,?,?,?,?,?,?,?)").run(String(100 + i), "9", "bulk", "kick", null, "r", "5", "Ana", T + 1000 + i);
j = await (await call(moderations, "/api/moderations", { headers: staff })).json(); assert.deepEqual([j.rows.length, j.hasMore, j.nextOffset], [25, true, 25]);
j = await (await call(moderations, "/api/moderations?offset=25", { headers: staff })).json(); assert.deepEqual([j.rows.length, j.hasMore], [5, false]);
r = await call(stats, "/api/stats", { headers: plain }); assert.equal(r.status, 403);
j = await (await call(stats, "/api/stats", { headers: staff })).json();
assert.equal(j.totals.sessions, 2); assert.equal(j.totals.avgPlayers, 20); assert.equal(j.totals.peakPlayers, 30); assert.equal(j.totals.avgDuration, 3900);
assert.deepEqual([j.totals.warns, j.totals.kicks, j.totals.bans, j.totals.avgModerators], [4, 1, 1, 2]);
assert.deepEqual(j.recent.map((x) => x.id), [2, 1]); assert.deepEqual(j.topHosts, [{ host_name: "Host A", sessions: 2 }]);
console.log("moderations/stats ok");

// ---- live status + public session list ----
const nowS = Math.floor(Date.now() / 1000);
r = await call(liveApi, "/api/live");                                                                    assert.deepEqual((await r.json()).live, []);
r = await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ live: [{ kind: "normal", host_name: "Host A", started_at: nowS - 600 }, { kind: "snowball", host_name: "Host B", started_at: 0 }] }) });
assert.deepEqual(await r.json(), { ok: true, moderations: 0, sessions: 0, balances: 0, skipped: 1 });
r = await call(liveApi, "/api/live"); j = await r.json();
assert.equal(j.live.length, 1); assert.equal(j.live[0].host_name, "Host A"); assert.equal(j.live[0].kind, "normal");
r = await call(sessionsApi, "/api/sessions"); j = await r.json();
assert.equal(j.live.length, 1); assert.equal(j.sessions.length, 2);
assert.deepEqual(Object.keys(j.sessions[0]).sort(), ["ended_at", "host_name", "id", "kind", "max_players", "started_at"]);   // no moderation counts or notes in public
await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ balances: [] }) });
assert.equal((await (await call(liveApi, "/api/live")).json()).live.length, 1);                          // a request without "live" leaves it alone
sqlite.prepare("UPDATE live SET updated_at = ?").run(nowS - 3600);
assert.deepEqual((await (await call(liveApi, "/api/live")).json()).live, []);                           // not refreshed for an hour -> stale, hidden
await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ live: [{ kind: "normal", host_name: "Host A", started_at: nowS - 600 }] }) });
await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ live: [] }) });
assert.deepEqual((await (await call(liveApi, "/api/live")).json()).live, []);                           // empty list clears it
console.log("live/sessions ok");

// ---- website -> bot requests ----
const ORIGIN = "https://eremh.pages.dev";
const post = (fn, path, who, obj, { origin = ORIGIN, ct = "application/json" } = {}) =>
  call(fn, path, { method: "POST", headers: { ...(who ? { cookie: who.cookie } : {}), ...(origin ? { origin } : {}), "content-type": ct }, body: JSON.stringify(obj) });
const staffU = await asUser("1378983256619221134", "Soundsluca", true);
const memberU = await asUser("4000", "Plain Member", false);
const mod = { roblox_id: "11096453703", punishment: "warning", reason: "rdming in safe zone" };

assert.equal((await post(moderateApi, "/api/moderate", null, mod)).status, 401);                          // not logged in
assert.equal((await post(moderateApi, "/api/moderate", memberU, mod)).status, 403);                       // not staff
assert.equal((await post(moderateApi, "/api/moderate", staffU, mod, { origin: "https://evil.example" })).status, 403);   // other site
assert.equal((await post(moderateApi, "/api/moderate", staffU, mod, { origin: null })).status, 403);
assert.equal((await post(moderateApi, "/api/moderate", staffU, mod, { ct: "text/plain" })).status, 415);
for (const bad of [{ ...mod, roblox_id: "a b" }, { ...mod, roblox_id: "12; DROP" }, { ...mod, roblox_id: 123 }, { ...mod, roblox_id: undefined }, { ...mod, punishment: "explode" }, { ...mod, reason: "   " }, { ...mod, reason: undefined }])
  assert.equal((await post(moderateApi, "/api/moderate", staffU, bad)).status, 400);
r = await post(moderateApi, "/api/moderate", staffU, { ...mod, roblox_id: " 11096453703 ", reason: "x".repeat(900) });
assert.equal(r.status, 200); const reqId = (await r.json()).id;
assert.equal(JSON.parse(sqlite.prepare("SELECT payload FROM requests WHERE id=?").get(reqId).payload).reason.length, 500);
assert.equal(JSON.parse(sqlite.prepare("SELECT payload FROM requests WHERE id=?").get(reqId).payload).roblox_id, "11096453703");
assert.equal((await post(moderateApi, "/api/moderate", staffU, mod)).status, 200);
assert.equal((await post(moderateApi, "/api/moderate", staffU, mod)).status, 200);
assert.equal((await post(moderateApi, "/api/moderate", staffU, mod)).status, 429);                         // 3 waiting is the limit

// the person who asked can follow it; nobody else can
j = await (await call(requestApi, "/api/request?id=" + reqId, { headers: { cookie: staffU.cookie } })).json(); assert.equal(j.status, "pending");
assert.equal((await call(requestApi, "/api/request?id=" + reqId, { headers: { cookie: memberU.cookie } })).status, 404);

// the bot collects, answers, and can't be impersonated
assert.equal((await call(botPending, "/api/bot/pending")).status, 401);
assert.equal((await call(botPending, "/api/bot/pending", { headers: { authorization: "Bearer nope" } })).status, 401);
assert.equal((await call(botResult, "/api/bot/result", { method: "POST", body: "{}" })).status, 401);
j = await (await call(botPending, "/api/bot/pending", { headers: auth })).json();
assert.equal(j.requests.length, 3); assert.equal(j.requests[0].kind, "moderation"); assert.equal(j.requests[0].user_id, "1378983256619221134"); assert.equal(j.requests[0].payload.punishment, "warning");
assert.equal((await (await call(botPending, "/api/bot/pending", { headers: auth })).json()).requests.length, 0);   // handed out only once
j = await (await call(requestApi, "/api/request?id=" + reqId, { headers: { cookie: staffU.cookie } })).json(); assert.equal(j.status, "sent");
await call(botResult, "/api/bot/result", { method: "POST", headers: auth, body: JSON.stringify({ id: reqId, ok: true, message: "Logged Warning 2.", data: { case_id: "123" } }) });
j = await (await call(requestApi, "/api/request?id=" + reqId, { headers: { cookie: staffU.cookie } })).json();
assert.deepEqual(j, { status: "done", message: "Logged Warning 2.", data: { case_id: "123" } });
await call(botResult, "/api/bot/result", { method: "POST", headers: auth, body: JSON.stringify({ id: reqId, ok: false, message: "again" }) });
assert.equal((await (await call(requestApi, "/api/request?id=" + reqId, { headers: { cookie: staffU.cookie } })).json()).status, "done");   // a finished request can't be rewritten
// unanswered requests fail instead of being run twice; old waiting ones expire
sqlite.prepare("UPDATE requests SET sent_at = ? WHERE status='sent'").run(nowS - 1000);
sqlite.prepare("INSERT INTO requests (id,kind,user_id,user_name,payload,status,created_at) VALUES ('old','moderation','1','x','{}','pending',?)").run(nowS - 1000);
await call(botPending, "/api/bot/pending", { headers: auth });
assert.equal(sqlite.prepare("SELECT COUNT(*) c FROM requests WHERE status IN ('pending','sent')").get().c, 0);
assert.match(sqlite.prepare("SELECT result FROM requests WHERE id='old'").get().result, /Expired/);
assert.match(sqlite.prepare("SELECT result FROM requests WHERE status='failed' AND id != 'old' LIMIT 1").get().result, /never confirmed/);

// tickets: forms, opening, listing, closing
j = await (await call(formsApi, "/api/tickets/forms")).json(); assert.equal(Object.keys(j.categories).length, 5);
const open = (b, who = memberU) => post(ticketOpenApi, "/api/tickets/open", who, b);
assert.equal((await open({ category: "support", answers: ["help"] }, null)).status, 401);
assert.equal((await open({ category: "nope", answers: ["x"] })).status, 400);
assert.equal((await open({ category: "constructor", answers: ["x"] })).status, 400);                     // not a real category even though the object has that property
assert.equal((await open({ category: "report", answers: ["only one"] })).status, 400);
assert.equal((await open({ category: "support", answers: ["   "] })).status, 400);
assert.equal((await open({ category: "support", answers: [{ a: 1 }] })).status, 400);
r = await open({ category: "report", answers: ["bad_guy", "He did <b>stuff</b>\u0000 " + "y".repeat(2000)] }); assert.equal(r.status, 200);
const tReq = JSON.parse(sqlite.prepare("SELECT payload FROM requests WHERE id=?").get((await r.json()).id).payload);
assert.equal(tReq.category, "report"); assert.equal(tReq.answers[1].value.length, 1000); assert.ok(!tReq.answers[1].value.includes("\u0000")); assert.equal(tReq.answers[0].label, "Player's discord/roblox username");

assert.equal((await call(ticketsApi, "/api/tickets", { headers: { cookie: memberU.cookie } })).status, 403);
assert.deepEqual((await (await call(ticketsApi, "/api/tickets", { headers: { cookie: staffU.cookie } })).json()).tickets, []);
const tk = [{ channel_id: "900", user_id: "4000", user_name: "Plain Member", category: "report", claimed_by: "Ana", created_at: nowS - 500 }, { channel_id: "bad", user_id: "1", user_name: "x", category: "support", created_at: 5 }];
r = await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ tickets: tk }) }); assert.equal((await r.json()).skipped, 1);
j = await (await call(ticketsApi, "/api/tickets", { headers: { cookie: staffU.cookie } })).json();
assert.equal(j.tickets.length, 1); assert.equal(j.tickets[0].claimed_by, "Ana"); assert.ok(j.updated_at);
const close = (b, who = staffU) => post(ticketCloseApi, "/api/tickets/close", who, b);
assert.equal((await close({ channel_id: "900", reason: "done" }, memberU)).status, 403);
assert.equal((await close({ channel_id: "901", reason: "done" })).status, 404);                          // not an open ticket
assert.equal((await close({ channel_id: "900", reason: " " })).status, 400);
assert.equal((await close({ channel_id: "x", reason: "done" })).status, 400);
r = await close({ channel_id: "900", reason: "Resolved" }); assert.equal(r.status, 200);
assert.equal(JSON.parse(sqlite.prepare("SELECT payload FROM requests WHERE id=?").get((await r.json()).id).payload).channel_id, "900");
await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ tickets: [] }) });
assert.deepEqual((await (await call(ticketsApi, "/api/tickets", { headers: { cookie: staffU.cookie } })).json()).tickets, []);

// roblox lookup (fake Roblox)
const fetchBefore = globalThis.fetch; const lookups = [];
globalThis.fetch = async (url, init) => {
    const u = String(url);
  const ok = (d) => new Response(JSON.stringify(d), { status: 200 });
  if (u.endsWith("/usernames/users")) { lookups.push(JSON.parse(init.body)); return JSON.parse(init.body).usernames[0].toLowerCase() === "swiftalt2" ? ok({ data: [{ id: 11096453703, name: "swiftALT2", displayName: "Swift" }] }) : ok({ data: [] }); }
  if (u.includes("/v1/users/11096453703")) return ok({ name: "swiftALT2", displayName: "Swift", created: "2013-03-04T01:35:53.07Z" });
  if (u.includes("/v1/users/2222222")) return ok({ name: "oldacc", displayName: "Old", created: "2020-01-01T00:00:00Z", isBanned: true });
  if (u.includes("/v1/users/3333333")) return new Response("{}", { status: 404 });
  if (u.includes("avatar-headshot")) return ok({ data: [{ state: "Completed", imageUrl: "https://tr.rbxcdn.com/h.png" }] });
  if (u.includes("thumbnails")) return ok({ data: [{ state: "Completed", imageUrl: "https://evil.example/a.png" }] });
  return new Response("no", { status: 500 });
};
assert.equal((await call(robloxApi, "/api/roblox?name=swiftalt2", { headers: { cookie: memberU.cookie } })).status, 403);
assert.equal((await call(robloxApi, "/api/roblox?name=a b", { headers: { cookie: staffU.cookie } })).status, 400);
assert.equal((await call(robloxApi, "/api/roblox?name=nobody_here", { headers: { cookie: staffU.cookie } })).status, 404);
sqlite.prepare("INSERT OR REPLACE INTO moderations VALUES ('w1','11096453703','swiftalt2','warning',1,'x','5','Ana',?)").run(nowS);
j = await (await call(robloxApi, "/api/roblox?name=@swiftalt2", { headers: { cookie: staffU.cookie } })).json();
assert.deepEqual([j.id, j.name, j.display_name, j.created, j.headshot, j.avatar, j.warnings, j.banned, j.by], ["11096453703", "swiftALT2", "Swift", 1362360953, "https://tr.rbxcdn.com/h.png", null, 1, false, "name"]);   // foreign image hosts are dropped
assert.deepEqual(lookups.at(-1), { usernames: ["swiftalt2"], excludeBannedUsers: false });              // the username is searched exactly as typed, banned accounts included
lookups.length = 0;
j = await (await call(robloxApi, "/api/roblox?name=SwiftAlt2", { headers: { cookie: staffU.cookie } })).json(); assert.equal(j.id, "11096453703"); assert.deepEqual(lookups.at(-1).usernames, ["SwiftAlt2"]);
lookups.length = 0;
for (const typed of ["11096453703", " https://www.roblox.com/users/11096453703/profile ", "https://www.roblox.com/en/users/11096453703/profile", "roblox.com/users/11096453703"]) {
  j = await (await call(robloxApi, "/api/roblox?name=" + encodeURIComponent(typed), { headers: { cookie: staffU.cookie } })).json();
  assert.deepEqual([j.id, j.by], ["11096453703", "id"], typed);
}
assert.equal(lookups.length, 0);                                                                          // a user ID never goes through a name search
j = await (await call(robloxApi, "/api/roblox?name=2222222", { headers: { cookie: staffU.cookie } })).json(); assert.equal(j.banned, true);
r = await call(robloxApi, "/api/roblox?name=3333333", { headers: { cookie: staffU.cookie } }); assert.equal(r.status, 404); assert.match((await r.json()).error, /user ID/);
assert.equal((await call(robloxApi, "/api/roblox?name=" + encodeURIComponent("12 34"), { headers: { cookie: staffU.cookie } })).status, 400);
assert.equal((await call(robloxApi, "/api/roblox?name=" + encodeURIComponent("https://evil.example/users/5/profile"), { headers: { cookie: staffU.cookie } })).status, 400);   // not a Roblox link, not a name, not a number
globalThis.fetch = async () => { throw new Error("down"); };
assert.equal((await call(robloxApi, "/api/roblox?name=swiftalt2", { headers: { cookie: staffU.cookie } })).status, 502);
globalThis.fetch = fetchBefore;

// ---- applications ----
assert.equal(hasHrRole(["1551281688376643605"], {}), true);                                                              // default HR role = the bot's MANAGEMENT_ROLE_ID
assert.equal(hasHrRole(["500"], {}), false); assert.equal(hasHrRole(["77"], { HR_ROLE_IDS: "76, 77" }), true); assert.equal(hasHrRole([], {}), false);
const hrU = await asUser("7000", "Hanna HR", false, true);
const applicantU = await asUser("7001", "Applicant", false);
assert.equal((await call(appsApi, "/api/applications")).status, 401);
assert.equal((await call(hrAppsApi, "/api/hr/applications", { headers: { cookie: staffU.cookie } })).status, 403);      // staff is not HR
assert.equal((await call(hrFormsGet, "/api/hr/forms", { headers: { cookie: memberU.cookie } })).status, 403);
assert.equal((await post(hrDecideApi, "/api/hr/decide", staffU, { id: 1, status: "accepted", reason: "x" })).status, 403);
assert.equal((await post(hrAddApi, "/api/hr/add", memberU, {})).status, 403);
assert.equal((await post(hrFormsPost, "/api/hr/forms", staffU, { action: "delete", id: "f1" })).status, 403);
assert.equal((await readSession(new Request("https://x.dev/", { headers: { cookie: hrU.cookie } }), env)).hr, true);
assert.equal((await readSession(new Request("https://x.dev/", { headers: { cookie: staffU.cookie } }), env)).hr, false);

const A = (id, o = {}) => ({ id, form_id: "moderator", form_title: "In-game Moderator", user_id: "7001", user_name: "Applicant", source: "web",
  answers: [{ q: "Roblox name?", a: "abc" }, { q: "Why?", a: "because <b>x</b>" }], status: "pending", submitted_at: nowS - 100, ...o });
const forms = [{ id: "moderator", title: "In-game Moderator", description: "Be 13+", builtin: true, questions: ["Roblox name?", "Why?"], open: true, accept_role_id: "555" },
  { id: "f1", title: "Designer", description: "", builtin: false, questions: ["Portfolio?"], open: false, accept_role_id: null }];
r = await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ app_forms: forms }) }); assert.equal(r.status, 200);
r = await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ applications: [A(1), A(2, { user_id: "9", user_name: "Other", status: "denied", decided_at: nowS, decided_by: "Hanna", reason: "no" }), A(0), A(3, { status: "weird" })] }) });
j = await r.json(); assert.equal(j.applications, 2); assert.equal(j.skipped, 2);
await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: ingestBody({ application_ids: [1, 2] }) });
assert.equal(sqlite.prepare("SELECT COUNT(*) c FROM applications").get().c, 2);

j = await (await call(appsApi, "/api/applications", { headers: { cookie: applicantU.cookie } })).json();
assert.equal(j.forms.length, 2); assert.equal(j.forms[0].id, "moderator"); assert.equal(j.forms[1].open, false); assert.equal(j.forms[0].accept_role_id, undefined);   // the role stays HR-only
assert.deepEqual(j.mine.map((a) => a.id), [1]); assert.equal(j.mine[0].answers, undefined);                           // you only see your own, without the long answers

const apply = (b, who = applicantU) => post(appApplyApi, "/api/applications/apply", who, b);
assert.equal((await apply({ form_id: "moderator", answers: ["a", "b"] }, null)).status, 401);
assert.equal((await apply({ form_id: "nope", answers: ["a", "b"] })).status, 404);
assert.equal((await apply({ form_id: "f1", answers: ["a"] })).status, 409);                                              // closed
assert.equal((await apply({ form_id: "moderator", answers: ["a"] })).status, 400);                                       // wrong number of answers
assert.equal((await apply({ form_id: "moderator", answers: ["a", "  "] })).status, 400);
assert.equal((await apply({ form_id: "moderator", answers: ["a", "x".repeat(1001)] })).status, 400);
assert.equal((await apply({ form_id: "moderator", answers: ["a", { x: 1 }] })).status, 400);
r = await apply({ form_id: "moderator", answers: ["a", "y".repeat(1000) + "\u0000"] }); assert.equal(r.status, 200);
const aReq = sqlite.prepare("SELECT kind, payload FROM requests WHERE id=?").get((await r.json()).id);
assert.equal(aReq.kind, "app_submit"); assert.equal(JSON.parse(aReq.payload).answers[1].length, 1000);

j = await (await call(hrAppsApi, "/api/hr/applications", { headers: { cookie: hrU.cookie } })).json();
assert.deepEqual(j.applications.map((a) => a.id), [1, 2]); assert.equal(j.applications[0].answers, undefined);          // pending first, no answers in the list
j = await (await call(hrAppsApi, "/api/hr/applications?id=1", { headers: { cookie: hrU.cookie } })).json();
assert.equal(j.application.answers[1].a, "because <b>x</b>");
assert.equal((await call(hrAppsApi, "/api/hr/applications?id=abc", { headers: { cookie: hrU.cookie } })).status, 400);
assert.equal((await call(hrAppsApi, "/api/hr/applications?id=99", { headers: { cookie: hrU.cookie } })).status, 404);

const decide = (b) => post(hrDecideApi, "/api/hr/decide", hrU, b);
assert.equal((await decide({ id: 1, status: "maybe", reason: "x" })).status, 400);
assert.equal((await decide({ id: 1, status: "accepted", reason: "  " })).status, 400);
assert.equal((await decide({ id: "1", status: "accepted", reason: "ok" })).status, 400);
assert.equal((await decide({ id: 99, status: "accepted", reason: "ok" })).status, 404);
assert.equal((await decide({ id: 2, status: "accepted", reason: "ok" })).status, 409);                                   // already decided
r = await decide({ id: 1, status: "denied", reason: "Not enough detail" }); assert.equal(r.status, 200);
assert.deepEqual(JSON.parse(sqlite.prepare("SELECT payload FROM requests WHERE id=?").get((await r.json()).id).payload), { id: 1, status: "denied", reason: "Not enough detail" });

const add = (b) => post(hrAddApi, "/api/hr/add", hrU, b);
assert.equal((await add({ form_id: "moderator", user_id: "abc", answers: ["a", "b"] })).status, 400);
assert.equal((await add({ form_id: "nope", user_id: "7002", answers: ["a", "b"] })).status, 404);
assert.equal((await add({ form_id: "moderator", user_id: "7002", answers: ["a"] })).status, 400);
assert.equal((await add({ form_id: "moderator", user_id: "7002", answers: ["", ""] })).status, 400);
r = await add({ form_id: "moderator", user_id: "7002", answers: ["a", ""] }); assert.equal(r.status, 200);
assert.equal(JSON.parse(sqlite.prepare("SELECT payload FROM requests WHERE id=?").get((await r.json()).id).payload).user_id, "7002");

const formPost = (b) => post(hrFormsPost, "/api/hr/forms", hrU, b);
j = await (await call(hrFormsGet, "/api/hr/forms", { headers: { cookie: hrU.cookie } })).json();
assert.equal(j.forms[0].accept_role_id, "555"); assert.equal(j.forms[1].open, false);
assert.equal((await formPost({ action: "explode" })).status, 400);
assert.equal((await formPost({ action: "save", title: "", questions: ["a"] })).status, 400);
assert.equal((await formPost({ action: "save", title: "T", questions: [] })).status, 400);
assert.equal((await formPost({ action: "save", title: "T", questions: Array(26).fill(0).map((_, i) => "q" + i) })).status, 400);
assert.equal((await formPost({ action: "save", title: "T", questions: ["a", "a"] })).status, 400);                      // duplicates
assert.equal((await formPost({ action: "save", title: "T", questions: ["a"], accept_role_id: "12ab" })).status, 400);
assert.equal((await formPost({ action: "open" })).status, 400);
assert.equal((await formPost({ action: "delete" })).status, 400);
r = await formPost({ action: "save", title: " Event team ", description: "d", questions: ["  Why? ", "How?"], accept_role_id: "123", open: true }); assert.equal(r.status, 200);
assert.deepEqual(JSON.parse(sqlite.prepare("SELECT payload FROM requests WHERE id=?").get((await r.json()).id).payload),
  { action: "save", id: null, title: "Event team", description: "d", questions: ["Why?", "How?"], accept_role_id: "123", open: true, required_role_ids: [] });
console.log("applications ok");

// ---- SSU sessions ----
assert.equal(hasSsuRole(["1551576889275981844"], {}), true); assert.equal(hasSsuRole(["1"], {}), false); assert.equal(hasSsuRole(["9"], { SSU_ROLE_IDS: "8,9" }), true);
const ssuU = await asUser("7100", "Sam SSU", false, false, true);
assert.equal((await call(ssuGet, "/api/ssu")).status, 401);
assert.equal((await call(ssuGet, "/api/ssu", { headers: { cookie: hrU.cookie } })).status, 403);                         // HR/staff alone is not SSU
assert.equal((await post(ssuPost, "/api/ssu", staffU, { action: "start", kind: "normal" })).status, 403);
r = await call(ssuGet, "/api/ssu", { headers: { cookie: ssuU.cookie } }); assert.equal(r.status, 200); assert.equal(r.headers.get("cache-control"), "no-store");
const sp = (b) => post(ssuPost, "/api/ssu", ssuU, b);
for (const bad of [{}, { action: "start", kind: "weird" }, { action: "explode", kind: "normal" }, { action: "vote", kind: "normal" }, { action: "vote", kind: "normal", votes_required: 0 },
  { action: "vote", kind: "normal", votes_required: "5" }, { action: "vote", kind: "normal", votes_required: 1001 }]) assert.equal((await sp(bad)).status, 400, JSON.stringify(bad));
const lastReq = async (r) => JSON.parse(sqlite.prepare("SELECT payload FROM requests WHERE id=?").get((await r.json()).id).payload);
assert.deepEqual(await lastReq(await sp({ action: "start", kind: "christmas", note: " Merry " })), { action: "start", kind: "christmas", note: "Merry" });
assert.deepEqual(await lastReq(await sp({ action: "vote", kind: "snowball", votes_required: 4, when: "Sat" })), { action: "vote", kind: "snowball", votes_required: 4, when: "Sat" });
assert.deepEqual(await lastReq(await sp({ action: "end", kind: "normal" })), { action: "end", kind: "normal" });

// /erase-data: only with the secret, removes the member, keeps other people's data
{
  const { onRequestPost } = await import("../functions/api/ingest.js");
  const count = (sql) => sqlite.prepare(sql).get().c;
  sqlite.exec("INSERT OR REPLACE INTO balances VALUES ('111','A',1,1,1), ('222','B',1,1,1)");
  sqlite.exec("INSERT OR REPLACE INTO moderations VALUES ('e1','900','X','ban',NULL,'r','111','A',1), ('e2','901','Y','kick',NULL,'r','222','B',1)");
  const post = (auth) => onRequestPost({ env: { DB, INGEST_SECRET: "k" }, request: new Request("https://x.dev/api/ingest", { method: "POST", headers: { authorization: auth }, body: JSON.stringify({ erase: { user_id: "111", roblox_id: "901" } }) }) });
  assert.equal((await post("Bearer no")).status, 401);
  assert.equal((await (await post("Bearer k")).json()).erased, true);
  assert.equal(count("SELECT COUNT(*) c FROM balances WHERE user_id='111'"), 0);
  assert.equal(count("SELECT COUNT(*) c FROM balances WHERE user_id='222'"), 1);
  assert.equal(count("SELECT COUNT(*) c FROM moderations WHERE case_id='e1' AND moderator_name='Deleted user'"), 1);
  assert.equal(count("SELECT COUNT(*) c FROM moderations WHERE case_id='e2'"), 0);
}

// emoji, Arabic/Persian and invisible-only input
{
  const { cleanText } = await import("../lib/guard.js");
  assert.equal(cleanText("👨‍👩‍👧 مرحبا می‌روم", 100), "👨‍👩‍👧 مرحبا می‌روم");
  assert.equal(cleanText("   ", 10), ""); assert.equal(cleanText("\u200d\u200c", 10), ""); assert.equal(cleanText("ab🚑", 3), "ab");
}

// webhook editor: only Discord webhook addresses, pings off unless asked, limits kept
{
  const { buildMessage, onRequestPost } = await import("../functions/api/hr/webhook.js");
  const m = buildMessage({ content: "hi @everyone", embeds: [{ title: "t", color: 5, image: { url: "javascript:x" } }, {}] }, false);
  assert.deepEqual(m.allowed_mentions.parse, []); assert.equal(m.embeds.length, 1); assert.equal(m.embeds[0].image, undefined);
  assert.equal(typeof buildMessage({ content: "" }, false), "string");
  const r = await onRequestPost({ env: { SESSION_SECRET: "s" }, request: new Request("https://x.dev/api/hr/webhook", { method: "POST", headers: { origin: "https://x.dev", "content-type": "application/json" }, body: "{}" }) });
  assert.equal(r.status, 401);
}

// webhook editor with an HR login: calls only discord.com, others are refused
{
  const { onRequestPost } = await import("../functions/api/hr/webhook.js");
  const { createSessionCookie } = await import("../lib/session.js");
  const env = { SESSION_SECRET: "s".repeat(40) };
  const login = async (hr) => (await createSessionCookie(new Request("https://x.dev/"), env, { uid: "1", name: "a", hr })).split(";")[0];
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async (u, i) => { calls.push([u, i]); return new Response(JSON.stringify({ id: "123456789012345678" })); };
  const post = async (hr, body) => onRequestPost({ env, request: new Request("https://x.dev/api/hr/webhook", { method: "POST", headers: { origin: "https://x.dev", "content-type": "application/json", cookie: await login(hr) }, body: JSON.stringify(body) }) });
  const url = "https://discord.com/api/webhooks/111111111111111111/" + "a".repeat(60);
  assert.equal((await post(false, { action: "send", url, message: { content: "x" } })).status, 403);
  assert.equal((await post(true, { action: "send", url: "https://evil.example/api/webhooks/1/2", message: { content: "x" } })).status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await post(true, { action: "send", url, message: { content: "x" } })).status, 200);
  assert.ok(calls[0][0].startsWith("https://discord.com/api/v10/webhooks/111111111111111111/") && calls[0][0].endsWith("?wait=true"));
  assert.equal((await post(true, { action: "edit", url, messageId: "https://discord.com/channels/1/2/123456789012345678", message: { content: "y" } })).status, 200);
  assert.equal(calls[1][1].method, "PATCH");
  globalThis.fetch = real;
}

// required roles survive the bot's sync and come back to HR; posting a card is validated
{
  const ingest = (await import("../functions/api/ingest.js")).onRequestPost;
  const forms = await import("../functions/api/hr/forms.js");
  const { createSessionCookie } = await import("../lib/session.js");
  const env = { DB, INGEST_SECRET: "k", SESSION_SECRET: "s".repeat(40) };
  const push = { app_forms: [{ id: "f1", title: "T", description: "", questions: ["q"], open: true, required_role_ids: ["123456789012345678"] }] };
  assert.equal((await ingest({ env, request: new Request("https://x.dev/api/ingest", { method: "POST", headers: { authorization: "Bearer k" }, body: JSON.stringify(push) }) })).status, 200);
  const cookie = (await createSessionCookie(new Request("https://x.dev/"), env, { uid: "9", name: "a", hr: true })).split(";")[0];
  const got = await (await forms.onRequestGet({ env, request: new Request("https://x.dev/api/hr/forms", { headers: { cookie } }) })).json();
  assert.deepEqual(got.forms[0].required_role_ids, ["123456789012345678"]);
  const post = (body) => forms.onRequestPost({ env, request: new Request("https://x.dev/api/hr/forms", { method: "POST", headers: { origin: "https://x.dev", "content-type": "application/json", cookie }, body: JSON.stringify(body) }) });
  assert.equal((await post({ action: "post", id: "f1", channel_id: "x", color: "#ffdd00" })).status, 400);
  assert.equal((await post({ action: "post", id: "f1", channel_id: "123456789012345678", color: "#ffdd00" })).status, 200);
}
console.log("web requests ok");
