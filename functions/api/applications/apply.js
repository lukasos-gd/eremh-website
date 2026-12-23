// POST /api/applications/apply {form_id, answers:[text,...]} -> asks the bot to file your application.
import { json, fail } from "../../../lib/http.js";
import { requireLogin } from "../../../lib/auth.js";
import { checkPost, readJson, cleanText } from "../../../lib/guard.js";
import { addRequest } from "../../../lib/queue.js";
import { parseList } from "./index.js";

export const ANSWER_MAX = 1000;     // same limit as the Discord application

export async function onRequestPost({ request, env }) {
  const bad = checkPost(request);
  if (bad) return bad;
  const { session, response } = await requireLogin(request, env);
  if (response) return response;
  const body = await readJson(request, 80000);
  if (!body || typeof body.form_id !== "string") return fail(400, "Invalid request.");
  const form = await env.DB.prepare("SELECT id, open, questions FROM app_forms WHERE id = ?").bind(body.form_id.slice(0, 30)).first();
  if (!form) return fail(404, "That application doesn't exist.");
  if (form.open !== 1) return fail(409, "This application is closed right now.");
  const questions = parseList(form.questions);
  if (!Array.isArray(body.answers) || body.answers.length !== questions.length) return fail(400, "Answer every question.");
  const answers = [];
  for (const raw of body.answers) {
    const value = cleanText(raw, ANSWER_MAX + 1);
    if (!value) return fail(400, "Answer every question.");
    if (value.length > ANSWER_MAX) return fail(400, `Keep each answer under ${ANSWER_MAX} characters.`);
    answers.push(value);
  }
  const id = await addRequest(env, session, "app_submit", { form_id: form.id, answers });
  if (!id) return fail(429, "You already have requests waiting. Give them a moment.");
  return json({ id });
}
