// /api/hr/webhook: the HR webhook editor. Sends, loads and edits messages of a Discord webhook the user pastes in.
// The webhook URL is used for this one call only: never stored or logged.
import { json, fail } from "../../../lib/http.js";
import { requireHr } from "../../../lib/auth.js";
import { checkPost, readJson, cleanText } from "../../../lib/guard.js";

// Only real Discord webhook addresses, and the address we call is rebuilt from the parts (no other host can be reached).
const HOOK = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/(\d{15,22})\/([\w-]{20,200})\/?(?:\?thread_id=(\d{15,22}))?$/;

export async function onRequestGet({ request, env }) {
  const { response } = await requireHr(request, env);
  return response || json({ ok: true });
}

export async function onRequestPost({ request, env }) {
  const bad = checkPost(request);
  if (bad) return bad;
  const { session, response } = await requireHr(request, env);
  if (response) return response;
  const body = await readJson(request, 40000);
  if (!body || !["send", "load", "edit"].includes(body.action)) return fail(400, "Invalid request.");
  const hook = HOOK.exec(String(body.url || "").trim());
  if (!hook) return fail(400, "That isn't a Discord webhook URL.");
  const [, id, token, thread] = hook;
  const messageId = /(\d{15,22})\/?$/.exec(String(body.messageId || "").trim())?.[1];
  if (body.action !== "send" && !messageId) return fail(400, "Give the message ID or message link.");

  let url = `https://discord.com/api/v10/webhooks/${id}/${token}`;
  if (body.action !== "send") url += `/messages/${messageId}`;
  const query = new URLSearchParams();
  if (thread) query.set("thread_id", thread);
  if (body.action === "send") query.set("wait", "true");
  if (query.size) url += "?" + query;

  const init = { method: { send: "POST", load: "GET", edit: "PATCH" }[body.action], redirect: "manual" };
  if (body.action !== "load") {
    const message = buildMessage(body.message, body.pings === true);
    if (typeof message === "string") return fail(400, message);
    if (body.action === "edit") { delete message.username; delete message.avatar_url; }   // Discord can't change these
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(message);
  }

  let res, data;
  try {
    res = await fetch(url, init);
    data = await res.json().catch(() => ({}));
  } catch {
    return fail(502, "Couldn't reach Discord. Check the channel before trying again.");
  }
  if (res.status === 429) return fail(429, "Discord says slow down. Try again in a minute.");
  if (!res.ok) return fail(400, "Discord refused it: " + String(data.message || res.status).slice(0, 200));
  console.log("webhook", body.action, "by", session.uid, "webhook", id);
  if (body.action !== "load") return json({ ok: true, messageId: data.id || messageId });
  return json({ ok: true, message: { content: data.content || "", embeds: (data.embeds || []).filter((e) => e.type === "rich" || !e.type).map(cleanEmbed).filter(Boolean) } });
}

const link = (v) => {
  const s = typeof v === "string" ? v.trim().slice(0, 2000) : "";
  return /^https?:\/\/\S+$/i.test(s) ? s : undefined;
};

/** Keeps only the parts the editor knows, cut to Discord's limits. */
export function cleanEmbed(e) {
  if (!e || typeof e !== "object") return null;
  const out = {};
  const text = (v, max) => cleanText(v, max) || undefined;
  out.title = text(e.title, 256);
  out.description = text(e.description, 4096);
  out.url = link(e.url);
  if (Number.isInteger(e.color) && e.color >= 0 && e.color <= 0xffffff) out.color = e.color;
  if (text(e.author?.name, 256)) out.author = { name: text(e.author.name, 256), url: link(e.author.url), icon_url: link(e.author.icon_url) };
  if (text(e.footer?.text, 2048)) out.footer = { text: text(e.footer.text, 2048), icon_url: link(e.footer.icon_url) };
  if (link(e.image?.url)) out.image = { url: link(e.image.url) };
  if (link(e.thumbnail?.url)) out.thumbnail = { url: link(e.thumbnail.url) };
  const fields = (Array.isArray(e.fields) ? e.fields : []).slice(0, 25)
    .map((f) => ({ name: text(f?.name, 256), value: text(f?.value, 1024), inline: f?.inline === true }))
    .filter((f) => f.name && f.value);
  if (fields.length) out.fields = fields;
  return out.title || out.description || out.author || out.footer || out.image || out.thumbnail || out.fields ? out : null;
}

/** The message to send, or a sentence saying what's wrong with it. */
export function buildMessage(m, pings) {
  if (!m || typeof m !== "object") return "Write a message first.";
  const embeds = (Array.isArray(m.embeds) ? m.embeds : []).slice(0, 10).map(cleanEmbed).filter(Boolean);
  const content = cleanText(m.content, 2000);
  if (!content && !embeds.length) return "Write some text or add an embed.";
  const size = embeds.reduce((n, e) => n + [e.title, e.description, e.author?.name, e.footer?.text, ...(e.fields || []).flatMap((f) => [f.name, f.value])]
    .reduce((s, t) => s + (t ? t.length : 0), 0), 0);
  if (size > 6000) return "The embeds are too long together (6000 characters at most).";
  const out = { content, embeds, allowed_mentions: { parse: pings ? ["everyone", "roles", "users"] : [] } };
  if (cleanText(m.username, 80)) out.username = cleanText(m.username, 80);
  if (link(m.avatar_url)) out.avatar_url = link(m.avatar_url);
  return out;
}
