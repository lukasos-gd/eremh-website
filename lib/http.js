// Small response helpers shared by every API route.
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers },
  });
}

export function fail(status, message) {
  return json({ error: message }, status);
}

export function redirect(location, headers = []) {
  const h = new Headers({ location, "cache-control": "no-store" });
  for (const [k, v] of headers) h.append(k, v);
  return new Response(null, { status: 302, headers: h });
}

export function cookies(request) {
  const out = {};
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export function setCookie(name, value, { maxAge, path = "/", secure = true } = {}) {
  let c = `${name}=${value}; Path=${path}; HttpOnly; SameSite=Lax`;
  if (secure) c += "; Secure";
  if (maxAge !== undefined) c += `; Max-Age=${maxAge}`;
  return c;
}
