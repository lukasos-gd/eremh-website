import { fail } from "./http.js";
import { readSession } from "./session.js";

export function staffRoleIds(env) {
  return String(env.STAFF_ROLE_IDS || "").split(/[\s,]+/).filter(Boolean);
}

export function hasStaffRole(roles, env) {
  const wanted = new Set(staffRoleIds(env));
  return (roles || []).some((r) => wanted.has(String(r)));
}

// HR can review applications and make application forms. The role is the bot's MANAGEMENT_ROLE_ID.
const DEFAULT_HR_ROLE = "1551281688376643605";
export function hasHrRole(roles, env) {
  const wanted = new Set(String(env.HR_ROLE_IDS || DEFAULT_HR_ROLE).split(/[\s,]+/).filter(Boolean));
  return (roles || []).some((r) => wanted.has(String(r)));
}

// SSU = people allowed to start/vote/end sessions from the website (the bot's SSU role).
const DEFAULT_SSU_ROLE = "1551576889275981844";
export function hasSsuRole(roles, env) {
  const wanted = new Set(String(env.SSU_ROLE_IDS || DEFAULT_SSU_ROLE).split(/[\s,]+/).filter(Boolean));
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

export async function requireHr(request, env) {
  const { session, response } = await requireLogin(request, env);
  if (response) return { response };
  return session.hr ? { session } : { response: fail(403, "HR only.") };
}

export async function requireSsu(request, env) {
  const { session, response } = await requireLogin(request, env);
  if (response) return { response };
  return session.ssu ? { session } : { response: fail(403, "SSU only.") };
}

export function avatarUrl(uid, hash) {
  if (hash) return `https://cdn.discordapp.com/avatars/${uid}/${hash}.png?size=128`;
  const idx = Number((BigInt(uid) >> 22n) % 6n);
  return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
}
