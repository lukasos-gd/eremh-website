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
import { onRequestGet as liveApi } from "../functions/api/live.js";
import { onRequestGet as sessionsApi } from "../functions/api/sessions.js";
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
const asUser = async (uid, name, staff) => {
  const c = await createSessionCookie(new Request("https://x.dev/"), env, { uid, name, avatar: null, staff });
  return { cookie: c.split(";")[0] };
};
const ingestBody = (o) => JSON.stringify(o);
const auth = { authorization: "Bearer ingest-secret" };

// ---- ingest ----
let r = await call(ingest, "/api/ingest", { method: "POST", body: "{}" });                                   assert.equal(r.status, 401);
r = await call(ingest, "/api/ingest", { method: "POST", headers: { authorization: "Bearer nope" }, body: "{}" }); assert.equal(r.status, 401);
r = await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: "{oops" });                      assert.equal(r.status, 400);
r = await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: "{}", e: { ...env, INGEST_SECRET: "" } }); assert.equal(r.status, 500);
r = await call(ingest, "/api/ingest", { method: "POST", headers: auth, body: "x".repeat(300000) });          assert.equal(r.status, 413);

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
assert.deepEqual(s, { uid: "20", name: "Staffer", avatar: null, staff: true });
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
assert.equal(r.status, 302); assert.equal(r.headers.get("location"), "/portal.html");
s = await readSession(new Request("https://x.dev/", { headers: { cookie: cookieOf(r, SESSION_COOKIE) } }), env);
assert.deepEqual(s, { uid: "123456789012345678", name: "Nick", avatar: "abc", staff: true });
assert.match(r.headers.getSetCookie().join("|"), /eremh_state=;.*Max-Age=0/);
discord = { roles: ["1", "2"] };
r = await cb(`code=c&state=${state}`, `eremh_state=${state}`);
s = await readSession(new Request("https://x.dev/", { headers: { cookie: cookieOf(r, SESSION_COOKIE) } }), env);
assert.deepEqual([s.name, s.staff], ["Luca", false]);                                                         // no nick -> global name; no staff role
discord = { status: 404 }; r = await cb(`code=c&state=${state}`, `eremh_state=${state}`); assert.equal(r.headers.get("location"), "/portal.html?error=not_member"); assert.equal(cookieOf(r, SESSION_COOKIE), "");
discord = { roles: [], tokenFail: true }; r = await cb(`code=c&state=${state}`, `eremh_state=${state}`); assert.equal(r.headers.get("location"), "/portal.html?error=failed");
discord = { roles: [] }; r = await cb(`code=c&state=WRONG`, `eremh_state=${state}`); assert.equal(r.headers.get("location"), "/portal.html?error=failed");
r = await cb(`code=c&state=${state}`); assert.equal(r.headers.get("location"), "/portal.html?error=failed");   // no state cookie
r = await cb(`error=access_denied&state=${state}`, `eremh_state=${state}`); assert.equal(r.headers.get("location"), "/portal.html?error=denied");
discord = { status: 500 }; r = await cb(`code=c&state=${state}`, `eremh_state=${state}`); assert.equal(r.headers.get("location"), "/portal.html?error=failed");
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
