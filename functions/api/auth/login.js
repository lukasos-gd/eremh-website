// GET /api/auth/login -> sends the visitor to Discord's login page.
import { fail, redirect, setCookie } from "../../../lib/http.js";
import { randomHex } from "../../../lib/crypto.js";
import { isSecure } from "../../../lib/session.js";

export async function onRequestGet({ request, env }) {
  const missing = ["DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "DISCORD_GUILD_ID", "SESSION_SECRET"].filter((k) => !env[k]);
  if (missing.length) {
    return fail(500, "Login isn't set up yet (missing environment variables: " + missing.join(", ") + ").");
  }
  const url = new URL(request.url);
  const state = randomHex(16);
  const auth = new URL("https://discord.com/oauth2/authorize");
  auth.search = new URLSearchParams({
    client_id: env.DISCORD_CLIENT_ID,
    response_type: "code",
    scope: "identify guilds.members.read",
    redirect_uri: `${url.origin}/api/auth/callback`,
    state,
    prompt: "none",
  }).toString();
  return redirect(auth.toString(), [
    ["set-cookie", setCookie("eremh_state", state, { maxAge: 600, path: "/api/auth", secure: isSecure(request) })],
  ]);
}
