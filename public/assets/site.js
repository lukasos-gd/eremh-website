// Menu toggle + link buttons taken from config.js
(function () {
  var btn = document.querySelector(".menu-btn"), nav = document.querySelector("nav.main");
  if (btn && nav) btn.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  });
  var S = window.SITE || {};
  document.querySelectorAll("[data-link]").forEach(function (el) {
    var url = S[el.getAttribute("data-link")];
    if (url) { el.href = url; el.rel = "noopener"; el.target = "_blank"; } else { el.hidden = true; }
  });
  // staff get an extra menu link (the server re-checks it on every request - this only hides the link)
  if (/^https?:$/.test(location.protocol) && nav && window.fetch) {
    fetch("/api/me", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (me) {
      if (!me.loggedIn) return;
      [[me.staff, "staff.html", "Staff"], [me.hr, "hr.html", "HR"], [me.ssu, "ssu.html", "SSU"]].forEach(function (x) {
        if (!x[0]) return;
        var a = document.createElement("a"); a.href = "/" + x[1]; a.textContent = x[2];
        if (location.pathname.slice(-x[1].length) === x[1]) a.setAttribute("aria-current", "page");
        nav.appendChild(a);
      });
    }).catch(function () {});
  }
  var y = document.getElementById("year"); if (y) y.textContent = new Date().getFullYear();
})();
