// GET /api/auth/callback -> Discord sends people back here after they approve the login.
import { redirect, cookies, setCookie } from "../../../lib/http.js";
import { safeEqual } from "../../../lib/crypto.js";
import { createSessionCookie, isSecure } from "../../../lib/session.js";
import { hasStaffRole, hasHrRole, hasSsuRole } from "../../../lib/auth.js";

const DISCORD = "https://discord.com/api/v10";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const secure = isSecure(request);
  const dropState = setCookie("eremh_state", "", { maxAge: 0, path: "/api/auth", secure });
  const back = (why) => redirect(`/dashboard.html?error=${why}`, [["set-cookie", dropState]]);

  if (url.searchParams.get("error")) return back("denied");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const saved = cookies(request).eremh_state;
  if (!code || !state || !saved || !(await safeEqual(state, saved))) return back("failed");

  try {
    const tokenRes = await fetch(`${DISCORD}/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.DISCORD_CLIENT_ID,
        client_secret: env.DISCORD_CLIENT_SECRET,
        grant_type: "authorization_code",
        code,
        redirect_uri: `${url.origin}/api/auth/callback`,
      }),
    });
    if (!tokenRes.ok) return back("failed");
    const { access_token } = await tokenRes.json();

    // The member object of our server: tells us if they're in it, and their roles.
    const memberRes = await fetch(`${DISCORD}/users/@me/guilds/${env.DISCORD_GUILD_ID}/member`, {
      headers: { authorization: `Bearer ${access_token}` },
    });
    if (memberRes.status === 404 || memberRes.status === 403) return back("not_member");
    if (!memberRes.ok) return back("failed");
    const member = await memberRes.json();
    const user = member.user;
    if (!user || !/^\d+$/.test(String(user.id))) return back("failed");

    const cookie = await createSessionCookie(request, env, {
      uid: user.id,
      name: String(member.nick || user.global_name || user.username || "Member").slice(0, 60).replace(/[\ud800-\udbff]$/, ""),
      avatar: user.avatar || null,
      staff: hasStaffRole(member.roles, env),
      hr: hasHrRole(member.roles, env),
      ssu: hasSsuRole(member.roles, env),
    });
    return redirect("/dashboard.html", [["set-cookie", cookie], ["set-cookie", dropState]]);
  } catch {
    return back("failed");
  }
}
