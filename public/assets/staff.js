(function () {
  var root = document.getElementById("staff");
  function show(node) { root.textContent = ""; root.appendChild(node); }

  $api("/api/me").then(function (res) {
    var me = res.data;
    if (!me.loggedIn) return show($loginBox("Log in with Discord to open the staff area."));
    if (!me.staff) return show($h("div", "alert", "This area is for staff only."));
    build();
  }).catch(function () { show($h("div", "alert", "The staff area can't be reached right now.")); });

  function build() {
    var tabs = $h("div", "tabs"), logTab = $h("button", "tab", "Moderation log"), statTab = $h("button", "tab", "Session stats");
    [logTab, statTab].forEach(function (t) { t.type = "button"; tabs.appendChild(t); });
    var logPane = $h("div"), statPane = $h("div");
    var wrap = $h("div"); wrap.appendChild(tabs); wrap.appendChild($h("div", "sp40")); wrap.appendChild(logPane); wrap.appendChild(statPane);
    show(wrap);
    function pick(which) {
      logTab.setAttribute("aria-pressed", which === "log"); statTab.setAttribute("aria-pressed", which === "stats");
      logPane.hidden = which !== "log"; statPane.hidden = which !== "stats";
      if (which === "stats" && !statPane.dataset.loaded) { statPane.dataset.loaded = "1"; loadStats(statPane); }
    }
    logTab.addEventListener("click", function () { pick("log"); });
    statTab.addEventListener("click", function () { pick("stats"); });
    buildLog(logPane);
    pick(location.hash === "#stats" ? "stats" : "log");
  }

  // ---------- moderation log ----------
  function buildLog(pane) {
    var input = $h("input"); input.id = "q"; input.type = "search"; input.autocomplete = "off";
    input.placeholder = "Search a Roblox name, Roblox ID, moderator or case number…"; input.setAttribute("aria-label", "Search the moderation log");
    var summary = $h("div"), list = $h("div"), more = $h("button", "btn more", "Load more"); more.type = "button"; more.hidden = true;
    pane.appendChild(input); pane.appendChild(summary); pane.appendChild($h("div", "sp40")); pane.appendChild(list); pane.appendChild(more);
    var offset = 0, timer = null, token = 0;

    function row(r) {
      var d = $h("article", "log-row");
      var label = r.punishment === "warning" ? "Warning" + (r.warning_number ? " " + r.warning_number : "") : r.punishment === "kick" ? "Kick" : "Ban";
      d.appendChild($h("div", "stamp " + (r.punishment === "ban" ? "ban" : r.punishment === "kick" ? "kick" : "warn"), label));
      var body = $h("div"), h3 = $h("h3");
      var a = $h("a", "", r.roblox_name); a.href = "https://www.roblox.com/users/" + encodeURIComponent(r.roblox_id) + "/profile"; a.target = "_blank"; a.rel = "noopener";
      h3.appendChild(a); body.appendChild(h3);
      body.appendChild($h("p", "reason", r.reason));
      body.appendChild($h("div", "meta", "by " + r.moderator_name + " · " + $fmt.date(r.created_at) + " · case " + r.case_id));
      d.appendChild(body);
      return d;
    }
    function load(reset) {
      var mine = ++token;
      if (reset) { offset = 0; list.textContent = ""; summary.textContent = ""; }
      $api("/api/moderations?q=" + encodeURIComponent(input.value.trim()) + "&offset=" + offset).then(function (res) {
        if (mine !== token) return;                       // an older search finished late
        if (!res.ok) { list.appendChild($h("div", "alert", "Couldn't load the log.")); return; }
        var d = res.data;
        if (d.player) {
          var p = d.player;
          summary.appendChild($h("div", "summary", p.name + " — " + p.warnings + (p.warnings === 1 ? " warning" : " warnings") + " · " + p.kicks + (p.kicks === 1 ? " kick" : " kicks") + " · " + p.bans + (p.bans === 1 ? " ban" : " bans")));
        }
        d.rows.forEach(function (r) { list.appendChild(row(r)); });
        if (!list.children.length) list.appendChild($h("p", "empty", input.value.trim() ? "No records match that search." : "No moderation records yet."));
        offset = d.nextOffset; more.hidden = !d.hasMore;
      }).catch(function () { list.appendChild($h("div", "alert", "Couldn't load the log.")); });
    }
    input.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(function () { load(true); }, 350); });
    more.addEventListener("click", function () { load(false); });
    load(true);
  }

  // ---------- session stats ----------
  function loadStats(pane) {
    $api("/api/stats").then(function (res) {
      if (!res.ok) return pane.appendChild($h("div", "alert", "Couldn't load the stats."));
      var t = res.data.totals;
      if (!t.sessions) return pane.appendChild($h("p", "empty", "No session info sheets yet. Hosts fill one in with /session info-sheet after each session."));
      var tiles = $h("div", "tiles");
      [["Sessions logged", $fmt.num(t.sessions)], ["Avg players", $fmt.num(t.avgPlayers, 1)], ["Peak players", $fmt.num(t.peakPlayers)],
       ["Avg length", $fmt.duration(t.avgDuration)], ["Avg mods on duty", $fmt.num(t.avgModerators, 1)],
       ["Warns", $fmt.num(t.warns)], ["Kicks", $fmt.num(t.kicks)], ["Bans", $fmt.num(t.bans)]].forEach(function (x) {
        var d = $h("div", "tile"); d.appendChild($h("b", "", x[1])); d.appendChild($h("span", "", x[0])); tiles.appendChild(d);
      });
      pane.appendChild(tiles);

      pane.appendChild($h("h2", "sub", "Top hosts"));
      var hl = $h("ul", "hostlist");
      res.data.topHosts.forEach(function (h) {
        var li = $h("li"); li.appendChild($h("span", "", h.host_name)); li.appendChild($h("b", "", h.sessions + (h.sessions === 1 ? " session" : " sessions"))); hl.appendChild(li);
      });
      pane.appendChild(hl);

      pane.appendChild($h("h2", "sub", "Recent sessions"));
      var peak = Math.max.apply(null, res.data.recent.map(function (s) { return s.max_players; }).concat([1]));
      res.data.recent.forEach(function (s) {
        var d = $h("div", "sess");
        var left = $h("div");
        left.appendChild($h("div", "when", $fmt.date(s.started_at) + " · " + (s.kind === "snowball" ? "Snowball" : "Session") + " #" + s.id));
        left.appendChild($h("div", "who", s.host_name + " · " + $fmt.duration(s.ended_at - s.started_at)));
        d.appendChild(left);
        var track = $h("div", "track"), fill = $h("div", "fill");
        fill.style.width = Math.max(2, Math.round(s.max_players / peak * 100)) + "%";
        track.appendChild(fill);
        var bar = $h("div", "barrow"); bar.appendChild(track); bar.appendChild($h("em", "", s.max_players + " players"));
        d.appendChild(bar);
        d.appendChild($h("div", "small", s.moderators + " mods · " + s.warns + " warns · " + s.kicks + " kicks · " + s.bans + " bans" + (s.notes ? " · " + s.notes : "")));
        pane.appendChild(d);
      });
    }).catch(function () { pane.appendChild($h("div", "alert", "Couldn't load the stats.")); });
  }
})();
