// POST /api/ingest -> the bot sends new moderation records, session info sheets and balances here.
// Protected by a shared secret (INGEST_SECRET); everything is an upsert, so sending the same record twice is harmless.
import { json, fail } from "../../lib/http.js";
import { safeEqual } from "../../lib/crypto.js";
import { str, idStr, int } from "../../lib/validate.js";

const MAX_ITEMS = 40;      // per list, and the bot sends small chunks anyway (stays inside D1's per-request query limits)
const MAX_BODY = 200_000;

export async function onRequestPost({ request, env }) {
  if (!env.INGEST_SECRET) return fail(500, "Ingest isn't set up (missing INGEST_SECRET).");
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ") || !(await safeEqual(auth.slice(7), env.INGEST_SECRET))) return fail(401, "Bad secret.");

  const text = await request.text();
  if (text.length > MAX_BODY) return fail(413, "Too much data in one request.");
  let body;
  try { body = JSON.parse(text); } catch { return fail(400, "Invalid JSON."); }

  const db = env.DB;
  const stmts = [];
  const counts = { moderations: 0, sessions: 0, balances: 0, skipped: 0 };
  const nowSec = Math.floor(Date.now() / 1000);
  const list = (v) => (Array.isArray(v) ? v.slice(0, MAX_ITEMS) : []);

  for (const m of list(body.moderations)) {
    const caseId = idStr(m.case_id), robloxId = idStr(m.roblox_id), modId = idStr(m.moderator_id);
    const created = int(m.created_at, 1);
    if (!caseId || !robloxId || !modId || !created || !["warning", "kick", "ban"].includes(m.punishment)) { counts.skipped++; continue; }
    stmts.push(db.prepare(
      `INSERT INTO moderations (case_id, roblox_id, roblox_name, punishment, warning_number, reason, moderator_id, moderator_name, created_at)
       VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT(case_id) DO UPDATE SET roblox_name=excluded.roblox_name, punishment=excluded.punishment,
         warning_number=excluded.warning_number, reason=excluded.reason, moderator_name=excluded.moderator_name`
    ).bind(caseId, robloxId, str(m.roblox_name, 40), m.punishment, m.warning_number == null ? null : int(m.warning_number, 0, 100000),
           str(m.reason, 500), modId, str(m.moderator_name, 60) || "Unknown", created));
    counts.moderations++;
  }

  for (const s of list(body.sessions)) {
    const id = int(s.id, 1), host = idStr(s.host_id), started = int(s.started_at, 1), ended = int(s.ended_at, 1);
    if (!id || !host || !started || !ended || ended < started) { counts.skipped++; continue; }
    stmts.push(db.prepare(
      `INSERT INTO sessions (id, kind, host_id, host_name, started_at, ended_at, max_players, moderators, warns, kicks, bans, notes)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, host_name=excluded.host_name, started_at=excluded.started_at, ended_at=excluded.ended_at,
         max_players=excluded.max_players, moderators=excluded.moderators, warns=excluded.warns, kicks=excluded.kicks, bans=excluded.bans, notes=excluded.notes`
    ).bind(id, s.kind === "snowball" ? "snowball" : "normal", host, str(s.host_name, 60) || "Unknown", started, ended,
           int(s.max_players, 0, 100000) ?? 0, int(s.moderators, 0, 100000) ?? 0, int(s.warns, 0, 1e6) ?? 0,
           int(s.kicks, 0, 1e6) ?? 0, int(s.bans, 0, 1e6) ?? 0, s.notes ? str(s.notes, 1000) : null));
    counts.sessions++;
  }

  // "live" is the full list of sessions running right now (an empty list clears it)
  if (Array.isArray(body.live)) {
    stmts.push(db.prepare("DELETE FROM live"));
    for (const l of body.live.slice(0, 2)) {
      const started = int(l.started_at, 0);
      if (!started) { counts.skipped++; continue; }
      stmts.push(db.prepare("INSERT OR REPLACE INTO live (kind, host_name, started_at, updated_at) VALUES (?,?,?,?)")
        .bind(l.kind === "snowball" ? "snowball" : "normal", str(l.host_name, 60) || "Unknown", started, nowSec));
    }
  }

  // "tickets" is the full list of open tickets (an empty list clears it)
  if (Array.isArray(body.tickets)) {
    stmts.push(db.prepare("DELETE FROM tickets"));
    for (const t of body.tickets.slice(0, 100)) {
      const ch = idStr(t.channel_id), uid = idStr(t.user_id), created = int(t.created_at, 0);
      if (!ch || !uid || !created) { counts.skipped++; continue; }
      stmts.push(db.prepare("INSERT OR REPLACE INTO tickets (channel_id, user_id, user_name, category, claimed_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?)")
        .bind(ch, uid, str(t.user_name, 60) || "Unknown", str(t.category, 30), t.claimed_by ? str(t.claimed_by, 60) : null, created, nowSec));
    }
  }

  const now = nowSec;
  for (const b of list(body.balances)) {
    const uid = idStr(b.user_id), wallet = int(b.wallet, 0), bank = int(b.bank, 0);
    if (!uid || wallet === null || bank === null) { counts.skipped++; continue; }
    stmts.push(db.prepare(
      `INSERT INTO balances (user_id, name, wallet, bank, updated_at) VALUES (?,?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET name=excluded.name, wallet=excluded.wallet, bank=excluded.bank, updated_at=excluded.updated_at`
    ).bind(uid, str(b.name, 60) || "Unknown", wallet, bank, now));
    counts.balances++;
  }

  if (stmts.length) await db.batch(stmts);
  return json({ ok: true, ...counts });
}
