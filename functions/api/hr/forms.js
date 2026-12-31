// GET  /api/hr/forms -> all application forms, including the role they give (HR only).
// POST /api/hr/forms {action:"save"|"open"|"delete", ...} -> asks the bot to change a form (HR only).
import { json, fail } from "../../../lib/http.js";
import { requireHr } from "../../../lib/auth.js";
import { checkPost, readJson, cleanText } from "../../../lib/guard.js";
import { idStr } from "../../../lib/validate.js";
import { addRequest } from "../../../lib/queue.js";
import { parseList } from "../applications/index.js";
import { FORM_RULES_TABLE } from "../../../lib/formRules.js";

export async function onRequestGet({ request, env }) {
  const { response } = await requireHr(request, env);
  if (response) return response;
  const { results } = await env.DB.prepare("SELECT id, title, description, questions, open, builtin, accept_role_id FROM app_forms ORDER BY builtin DESC, title").all();
  await env.DB.prepare(FORM_RULES_TABLE).run();
  const rules = await env.DB.prepare("SELECT id, roles FROM app_form_rules").all();
  const needs = new Map(rules.results.map((r) => [r.id, parseList(r.roles)]));
  return json({ forms: results.map((f) => ({ ...f, questions: parseList(f.questions), open: f.open === 1, builtin: f.builtin === 1, required_role_ids: needs.get(f.id) || [] })) });
}

export async function onRequestPost({ request, env }) {
  const bad = checkPost(request);
  if (bad) return bad;
  const { session, response } = await requireHr(request, env);
  if (response) return response;
  const body = await readJson(request, 40000);
  if (!body) return fail(400, "Invalid request.");
  const id = typeof body.id === "string" && body.id ? body.id.slice(0, 30) : null;
  let payload;
  if (body.action === "open") {
    if (!id) return fail(400, "Pick a form.");
    payload = { action: "open", id, open: body.open === true };
  } else if (body.action === "delete") {
    if (!id) return fail(400, "Pick a form.");
    payload = { action: "delete", id };
  } else if (body.action === "post") {
    const channel = idStr(body.channel_id), color = /^#([0-9a-f]{6})$/i.exec(String(body.color || ""));
    if (!id || !channel || channel === "0") return fail(400, "Pick a form and give a channel ID.");
    if (!color) return fail(400, "Pick a colour.");
    payload = { action: "post", id, channel_id: channel, color: parseInt(color[1], 16) };
  } else if (body.action === "save") {
    const title = cleanText(body.title, 80);
    if (!title) return fail(400, "Give the form a title.");
    if (!Array.isArray(body.questions) || body.questions.length < 1 || body.questions.length > 25) return fail(400, "A form needs 1 to 25 questions.");
    const questions = [];
    for (const q of body.questions) {
      const text = cleanText(q, 250);
      if (!text) return fail(400, "Questions can't be empty.");
      if (questions.includes(text)) return fail(400, "Every question must be different.");
      questions.push(text);
    }
    const role = body.accept_role_id === "" || body.accept_role_id == null ? "" : idStr(body.accept_role_id);
    if (role === null) return fail(400, "The role ID must be numbers only (or empty).");
    const needed = Array.isArray(body.required_role_ids) ? body.required_role_ids : [];
    if (needed.length > 10 || needed.some((r) => !idStr(r))) return fail(400, "Required roles must be up to 10 role IDs (numbers).");
    payload = { action: "save", id, required_role_ids: needed.map(idStr), title, description: cleanText(body.description, 1000), questions, accept_role_id: role, open: body.open === true };
  } else {
    return fail(400, "Unknown action.");
  }
  const rid = await addRequest(env, session, "app_form", payload);
  if (!rid) return fail(429, "You already have requests waiting. Give them a moment.");
  return json({ id: rid });
}
