// POST /api/hr/add {form_id, user_id, answers:[text,...]} -> asks the bot to add an application for someone (HR only).
import { json, fail } from "../../../lib/http.js";
import { requireHr } from "../../../lib/auth.js";
import { checkPost, readJson, cleanText } from "../../../lib/guard.js";
import { idStr } from "../../../lib/validate.js";
import { addRequest } from "../../../lib/queue.js";
import { parseList } from "../applications/index.js";
import { ANSWER_MAX } from "../applications/apply.js";

export async function onRequestPost({ request, env }) {
  const bad = checkPost(request);
  if (bad) return bad;
  const { session, response } = await requireHr(request, env);
  if (response) return response;
  const body = await readJson(request, 80000);
  const user = body && idStr(body.user_id);
  if (!body || typeof body.form_id !== "string" || !user) return fail(400, "Give the applicant's Discord user ID (numbers only).");
  const form = await env.DB.prepare("SELECT id, questions FROM app_forms WHERE id = ?").bind(body.form_id.slice(0, 30)).first();
  if (!form) return fail(404, "That form doesn't exist.");
  const questions = parseList(form.questions);
  if (!Array.isArray(body.answers) || body.answers.length !== questions.length) return fail(400, "The answers don't match the form.");
  const answers = [];
  for (const raw of body.answers) {
    const value = cleanText(raw, ANSWER_MAX + 1);
    if (value.length > ANSWER_MAX) return fail(400, `Keep each answer under ${ANSWER_MAX} characters.`);
    answers.push(value);
  }
  if (!answers.some(Boolean)) return fail(400, "Fill in at least one answer.");
  const id = await addRequest(env, session, "app_add", { form_id: form.id, user_id: user, answers });
  if (!id) return fail(429, "You already have requests waiting. Give them a moment.");
  return json({ id });
}
