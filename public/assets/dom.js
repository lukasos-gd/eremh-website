// Tiny helpers shared by the dashboard pages. Everything is built with textContent, never innerHTML.
window.$h = function (tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) { e.textContent = text; e.dir = "auto"; }
  return e;
};
window.$fmt = {
  money: function (n) { return "$" + Number(n).toLocaleString("en-US"); },
  date: function (sec) { return new Date(sec * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); },
  day: function (sec) { return new Date(sec * 1000).toLocaleDateString(undefined, { dateStyle: "medium" }); },
  duration: function (sec) {
    var m = Math.round(sec / 60), h = Math.floor(m / 60);
    return h ? h + "h " + (m % 60) + "m" : m + "m";
  },
  num: function (n, d) { return Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: d || 0 }); }
};
window.$api = function (path, opts) {
  return fetch(path, Object.assign({ credentials: "same-origin" }, opts || {})).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (data) { return { status: r.status, ok: r.ok, data: data }; });
  });
};
window.$loginBox = function (text) {
  var box = $h("div", "panel");
  box.appendChild($h("p", "", text));
  var a = $h("a", "btn primary", "Log in with Discord"); a.href = "/api/auth/login";
  box.appendChild(a);
  box.appendChild($legalNote("Logging in shares your name, avatar and server roles with us."));
  return box;
};

window.$post = function (path, obj) {
  return fetch(path, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(obj) }).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (data) { return { status: r.status, ok: r.ok, data: data }; });
  });
};
// Follows a request the bot is working on until it's finished (or ~90 s pass). done(status, message, data)
window.$follow = function (id, done) {
  var tries = 0;
  (function tick() {
    $api("/api/request?id=" + encodeURIComponent(id)).then(function (res) {
      var d = res.data || {};
      if (res.ok && (d.status === "done" || d.status === "failed")) return done(d.status, d.message || "", d.data);
      if (++tries > 45) return done("failed", "The bot is taking too long. Check Discord before trying again.", null);
      setTimeout(tick, 2000);
    }).catch(function () {
      if (++tries > 45) return done("failed", "Lost the connection. Check Discord before trying again.", null);
      setTimeout(tick, 2000);
    });
  })();
};
window.$field = function (labelText, control) {
  if (control.tagName === "TEXTAREA" || control.type === "text") control.dir = "auto";
  var wrap = $h("label", "field"); wrap.appendChild($h("span", "", labelText)); wrap.appendChild(control); return wrap;
};

// The small "what happens to this" line shown next to forms and the login button.
function $legalNote(text) {
  var n = document.createElement("p"); n.className = "legal-note"; n.appendChild(document.createTextNode(text + " See our "));
  [["/privacy.html", "Privacy & cookies"], ["/terms.html", "Terms"]].forEach(function (x, i) {
    if (i) n.appendChild(document.createTextNode(" and "));
    var a = document.createElement("a"); a.href = x[0]; a.textContent = x[1]; n.appendChild(a);
  });
  n.appendChild(document.createTextNode("."));
  return n;
}
