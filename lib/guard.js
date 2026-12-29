// Checks for routes that change things.
import { fail } from "./http.js";

/** POST routes must come from our own pages: same Origin, JSON body. Returns a Response to send back, or null when fine. */
export function checkPost(request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return fail(403, "Cross-site requests aren't allowed.");
  if (!(request.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) return fail(415, "Send JSON.");
  return null;
}

export async function readJson(request, maxBytes = 8000) {
  const text = await request.text();
  if (text.length > maxBytes) return null;
  try { const v = JSON.parse(text); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; }
}

/** Plain text from a form box: trimmed, control characters dropped, length capped. */
export function cleanText(v, max) {
  if (typeof v !== "string") return "";
  const text = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "").trim()
    .slice(0, max).replace(/[\ud800-\udbff]$/, "");            // never cut an emoji in half
  return /[^\s\u200c\u200d]/.test(text) ? text : "";
}
