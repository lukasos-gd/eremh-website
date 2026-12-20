// Rulebook: grouped by category, with tabs and search. Data comes from rules-data.js (see tools/build_rules.py).
(function () {
  var D = window.RULES_DATA; if (!D) return;
  var list = document.getElementById("list"), q = document.getElementById("q"),
      tabs = document.getElementById("tabs"), count = document.getElementById("count");
  var current = "all", number = 0;

  function sev(p) {
    p = p.toLowerCase();
    if (p.indexOf("ban") > -1) return "ban";
    if (p.indexOf("kick") > -1) return "kick";
    if (p.indexOf("warn") > -1 || p.indexOf("mute") > -1) return "warn";
    return "other";
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e;
  }
  // stable numbers: they never change when you search or filter
  D.categories.forEach(function (c) { c.rules.forEach(function (r) { r.no = "R-" + String(++number).padStart(2, "0"); }); });

  function mkTab(key, label) {
    var b = el("button", "tab", label); b.type = "button"; b.dataset.key = key;
    b.setAttribute("aria-pressed", key === current ? "true" : "false");
    b.addEventListener("click", function () { current = key; render(); });
    return b;
  }
  tabs.appendChild(mkTab("all", "All rules"));
  D.categories.forEach(function (c) { tabs.appendChild(mkTab(c.key, c.label.replace(/ Rules$/, ""))); });

  function render() {
    tabs.querySelectorAll(".tab").forEach(function (t) { t.setAttribute("aria-pressed", t.dataset.key === current ? "true" : "false"); });
    var term = q.value.trim().toLowerCase(), n = 0;
    list.textContent = "";
    D.categories.forEach(function (c) {
      if (current !== "all" && c.key !== current) return;
      var matches = c.rules.filter(function (r) {
        return !term || (r.title + " " + r.text + " " + r.punishment + " " + c.label).toLowerCase().indexOf(term) > -1;
      });
      if (!matches.length) return;
      var sec = el("div", "cat");
      sec.appendChild(el("h2", "", c.label));
      matches.forEach(function (r) {
        var row = el("article", "rule"), body = el("div");
        row.appendChild(el("div", "code", r.no));
        body.appendChild(el("h3", "", r.title));
        body.appendChild(el("p", "", r.text));
        row.appendChild(body);
        row.appendChild(el("div", "stamp " + sev(r.punishment), r.punishment));
        sec.appendChild(row); n++;
      });
      list.appendChild(sec);
    });
    if (!n) list.appendChild(el("div", "empty", "No rule matches that search."));
    count.textContent = n + (n === 1 ? " rule shown" : " rules shown");
  }
  q.addEventListener("input", render);
  render();
})();
