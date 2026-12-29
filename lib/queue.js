// Requests the website hands to the bot. The bot polls for them (it sits on a host that can't be reached from outside).
export const PENDING_LIMIT = 3;        // one person can have this many unfinished requests at a time
export const EXPIRE_SECONDS = 300;     // a request the bot hasn't picked up by then is dropped, so it can never run "late"
export const SENT_TIMEOUT = 120;       // picked up but never answered

export async function addRequest(env, session, kind, payload) {
  const now = Math.floor(Date.now() / 1000);
  const open = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM requests WHERE user_id = ? AND status IN ('pending','sent') AND created_at > ?"
  ).bind(session.uid, now - EXPIRE_SECONDS).first();
  if (open.n >= PENDING_LIMIT) return null;
  const id = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO requests (id, kind, user_id, user_name, payload, status, created_at) VALUES (?,?,?,?,?, 'pending', ?)"
  ).bind(id, kind, session.uid, String(session.name || "Unknown").slice(0, 60).replace(/[\ud800-\udbff]$/, ""), JSON.stringify(payload), now).run();
  return id;
}
