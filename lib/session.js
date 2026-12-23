// Stateless login session: a signed cookie holding who you are and whether you're staff. Nothing from Discord's token is kept.
import { b64url, unb64url, sign, safeEqual } from "./crypto.js";
import { cookies, setCookie } from "./http.js";

export const SESSION_COOKIE = "eremh_session";
export const SESSION_SECONDS = 6 * 3600;   // roles are re-checked from Discord every time someone logs in again

export function isSecure(request) {
  return new URL(request.url).protocol === "https:";
}

export async function createSessionCookie(request, env, user) {
  const payload = { ...user, exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS };
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const token = `${body}.${await sign(body, env.SESSION_SECRET)}`;
  return setCookie(SESSION_COOKIE, token, { maxAge: SESSION_SECONDS, secure: isSecure(request) });
}

export function clearSessionCookie(request) {
  return setCookie(SESSION_COOKIE, "", { maxAge: 0, secure: isSecure(request) });
}

/** Returns {uid, name, avatar, staff, hr} or null. */
export async function readSession(request, env) {
  const token = cookies(request)[SESSION_COOKIE];
  if (!token || !env.SESSION_SECRET) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  if (!(await safeEqual(sig, await sign(body, env.SESSION_SECRET)))) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(unb64url(body)));
    if (!p.uid || typeof p.exp !== "number" || p.exp < Date.now() / 1000) return null;
    return { uid: String(p.uid), name: String(p.name || ""), avatar: p.avatar || null, staff: p.staff === true, hr: p.hr === true, ssu: p.ssu === true };
  } catch {
    return null;
  }
}
