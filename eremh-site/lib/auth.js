import { fail } from "./http.js";
import { readSession } from "./session.js";

export function staffRoleIds(env) {
  return String(env.STAFF_ROLE_IDS || "").split(/[\s,]+/).filter(Boolean);
}

export function hasStaffRole(roles, env) {
  const wanted = new Set(staffRoleIds(env));
  return (roles || []).some((r) => wanted.has(String(r)));
}

/** Returns {session} when allowed, or {response} to send straight back. */
export async function requireLogin(request, env) {
  const session = await readSession(request, env);
  return session ? { session } : { response: fail(401, "Log in with Discord first.") };
}

export async function requireStaff(request, env) {
  const { session, response } = await requireLogin(request, env);
  if (response) return { response };
  return session.staff ? { session } : { response: fail(403, "Staff only.") };
}

export function avatarUrl(uid, hash) {
  if (hash) return `https://cdn.discordapp.com/avatars/${uid}/${hash}.png?size=128`;
  const idx = Number((BigInt(uid) >> 22n) % 6n);
  return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
}
