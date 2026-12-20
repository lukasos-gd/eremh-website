// GET /api/tickets/forms -> the ticket categories and their questions (public).
import { json } from "../../../lib/http.js";
import { TICKET_CATEGORIES } from "../../../lib/forms.js";

export async function onRequestGet() {
  return json({ categories: TICKET_CATEGORIES }, 200, { "cache-control": "public, max-age=300" });
}
