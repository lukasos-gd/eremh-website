// Takes the exact requests the Python bot test captured (/tmp/captured.json) and feeds them to the real /api/ingest.
//   python3 -I t10.py ... && node --no-warnings test/bot-payloads.test.js
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { onRequestPost as ingest } from "../functions/api/ingest.js";

const sqlite = new DatabaseSync(":memory:");
sqlite.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
class Stmt { constructor(s){this.sql=s;this.a=[]} bind(...a){this.a=a;return this} async run(){sqlite.prepare(this.sql).run(...this.a)} }
const DB = { prepare: (s) => new Stmt(s), async batch(st){ for (const s of st) await s.run(); } };
const env = { DB, INGEST_SECRET: "ingest-secret" };

const requests = JSON.parse(readFileSync("/tmp/captured.json", "utf8"));
let skipped = 0;
for (const body of requests) {
  const res = await ingest({ request: new Request("https://x.dev/api/ingest", { method: "POST", headers: { authorization: "Bearer ingest-secret" }, body: JSON.stringify(body) }), env });
  const j = await res.json(); assert.equal(res.status, 200); skipped += j.skipped;
}
assert.equal(skipped, 0, "the website rejected something the bot sent");
const one = sqlite.prepare("SELECT * FROM moderations WHERE case_id = '1582094990656410479'").get();
assert.deepEqual([one.roblox_id, one.moderator_name, one.punishment, one.warning_number], ["11096453703", "Moderator One", "warning", 1]);
assert.equal(sqlite.prepare("SELECT COUNT(*) c FROM moderations").get().c, 102);
assert.deepEqual(sqlite.prepare("SELECT id, host_name, max_players, notes FROM sessions ORDER BY id").all().map((r) => ({ ...r })).slice(0, 1), [{ id: 1, host_name: "Host Seven", max_players: 30, notes: "ok" }]);
assert.deepEqual(sqlite.prepare("SELECT user_id, name, wallet + bank AS t FROM balances ORDER BY user_id").all().map((r) => ({ ...r })), [{ user_id: "2", name: "Rich Rita", t: 10000 }, { user_id: "7", name: "Host Seven", t: 0 }]);
console.log("bot payloads accepted by the website ok");
