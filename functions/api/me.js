// GET /api/me -> who is logged in, plus their balance and rank.
import { json } from "../../lib/http.js";
import { readSession } from "../../lib/session.js";
import { avatarUrl } from "../../lib/auth.js";

const FRESH_SECONDS = 2 * 24 * 3600;   // people who left the server stop showing up in rankings

export async function onRequestGet({ request, env }) {
  const s = await readSession(request, env);
  if (!s) return json({ loggedIn: false });

  let balance = null;
  try {
    const row = await env.DB.prepare("SELECT wallet, bank, updated_at FROM balances WHERE user_id = ?").bind(s.uid).first();
    if (row) {
      const total = row.wallet + row.bank;
      const ahead = await env.DB.prepare(
        "SELECT COUNT(*) AS c FROM balances WHERE updated_at > ? AND (wallet + bank) > ?"
      ).bind(Math.floor(Date.now() / 1000) - FRESH_SECONDS, total).first();
      balance = { wallet: row.wallet, bank: row.bank, total, rank: (ahead?.c ?? 0) + 1, updatedAt: row.updated_at };
    }
  } catch { /* the database may not be set up yet - the dashboard still works without a balance */ }

  return json({
    loggedIn: true,
    user: { id: s.uid, name: s.name, avatar: avatarUrl(s.uid, s.avatar) },
    staff: s.staff,
    hr: s.hr,
    ssu: s.ssu,
    balance,
  });
}
