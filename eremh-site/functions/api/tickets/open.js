// POST /api/tickets/open {category, answers:[text,...]} -> asks the bot to open a ticket for the logged-in member.
import { json, fail } from "../../../lib/http.js";
import { requireLogin } from "../../../lib/auth.js";
import { checkPost, readJson, cleanText } from "../../../lib/guard.js";
import { TICKET_CATEGORIES } from "../../../lib/forms.js";
import { addRequest } from "../../../lib/queue.js";

export async function onRequestPost({ request, env }) {
  const bad = checkPost(request);
  if (bad) return bad;
  const { session, response } = await requireLogin(request, env);
  if (response) return response;
  const body = await readJson(request);
  if (!body) return fail(400, "Invalid request.");
  const cat = Object.hasOwn(TICKET_CATEGORIES, body.category) ? TICKET_CATEGORIES[body.category] : null;
  if (!cat) return fail(400, "Pick a ticket category.");
  if (!Array.isArray(body.answers) || body.answers.length !== cat.fields.length) return fail(400, "Fill in every box.");
  const answers = [];
  for (let i = 0; i < cat.fields.length; i++) {
    const value = cleanText(body.answers[i], cat.fields[i].max);
    if (!value) return fail(400, `"${cat.fields[i].label}" can't be empty.`);
    answers.push({ label: cat.fields[i].label, value });
  }
  const id = await addRequest(env, session, "ticket_open", { category: body.category, answers });
  if (!id) return fail(429, "You already have requests waiting. Give them a moment.");
  return json({ id });
}
