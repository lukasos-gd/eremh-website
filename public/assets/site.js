// Menu toggle + link buttons taken from config.js
(function () {
  var btn = document.querySelector(".menu-btn"), nav = document.querySelector("nav.main");
  if (btn && nav) btn.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  });
  // keyboard users: skip past the menu, and close it with Escape
  var head = document.querySelector("header.site");
  var main = document.querySelector(".page-head, .hero");
  if (head && main) {
    main = main.closest("body > *");
    if (!main.id) main.id = "content";
    main.tabIndex = -1;
    var skip = document.createElement("a"); skip.className = "skip"; skip.href = "#" + main.id; skip.textContent = "Skip to content";
    document.body.insertBefore(skip, document.body.firstChild);
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && btn && nav && nav.classList.contains("open")) {
      nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); btn.focus();
    }
  });
  // staff see more links: drop the long name first, then use the Menu button, instead of squashing words
  var bar = head && head.querySelector(".bar");
  function fit() {
    head.classList.remove("nobrand", "compact");
    if (bar.scrollWidth > bar.clientWidth + 1) head.classList.add("nobrand");
    if (bar.scrollWidth > bar.clientWidth + 1) head.classList.add("compact");
  }
  if (bar && nav) {
    fit();
    window.addEventListener("resize", fit);
    new MutationObserver(fit).observe(nav, { childList: true });
    if (document.fonts) document.fonts.ready.then(fit);
  }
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
