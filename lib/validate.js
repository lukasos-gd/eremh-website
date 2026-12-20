// Strict checks for what the bot sends to /api/ingest.
export const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : v == null ? "" : String(v).slice(0, max));
export const idStr = (v) => (/^\d{1,25}$/.test(String(v)) ? String(v) : null);
export function int(v, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}
