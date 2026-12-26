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
    var defs = [["log", "Moderation log"], ["mod", "New moderation"], ["tickets", "Tickets"], ["stats", "Session stats"]];
    var tabs = $h("div", "tabs"), wrap = $h("div"), panes = {}, buttons = {};
    wrap.appendChild(tabs); wrap.appendChild($h("div", "sp40"));
    defs.forEach(function (d) {
      var b = $h("button", "tab", d[1]); b.type = "button"; tabs.appendChild(b); buttons[d[0]] = b;
      panes[d[0]] = $h("div"); wrap.appendChild(panes[d[0]]);
      b.addEventListener("click", function () { pick(d[0]); });
    });
    show(wrap);
    var loaders = { stats: loadStats, mod: buildModerate, tickets: buildTickets };
    function pick(which) {
      defs.forEach(function (d) { buttons[d[0]].setAttribute("aria-pressed", d[0] === which); panes[d[0]].hidden = d[0] !== which; });
      if (loaders[which] && !panes[which].dataset.loaded) { panes[which].dataset.loaded = "1"; loaders[which](panes[which]); }
      if (which === "tickets" && panes.tickets.refresh) panes.tickets.refresh();
    }
    buildLog(panes.log);
    var h = location.hash.slice(1);
    pick(panes[h] ? h : "log");
    window.addEventListener("hashchange", function () { var n = location.hash.slice(1); if (panes[n]) pick(n); });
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
        left.appendChild($h("div", "when", $fmt.date(s.started_at) + " · " + ({snowball: "Snowball", christmas: "Christmas"}[s.kind] || "Session") + " #" + s.id));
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

  // ---------- new moderation (same flow as /moderate: preview, then confirm) ----------
  function buildModerate(pane) {
    pane.appendChild($h("p", "", "Log a warning, kick or ban for a Roblox player. You'll see a preview first; nothing is posted until you confirm."));
    var name = $h("input"); name.type = "text"; name.maxLength = 120; name.autocomplete = "off"; name.placeholder = "Username, user ID or profile link";
    var kind = $h("select");
    [["warning", "Warning"], ["kick", "Kick"], ["ban", "Ban"]].forEach(function (o) { var op = $h("option", "", o[1]); op.value = o[0]; kind.appendChild(op); });
    var reason = $h("textarea"); reason.maxLength = 500; reason.placeholder = "Why?";
    var form = $h("div", "panel");
    form.appendChild($field("Roblox player", name)); form.appendChild($field("Punishment", kind)); form.appendChild($field("Reason", reason));
    var go = $h("button", "btn primary small", "Preview"); go.type = "button";
    var row = $h("div", "btnrow"); row.appendChild(go); form.appendChild(row);
    var out = $h("div");
    pane.appendChild(form); pane.appendChild(out);

    function say(text, good) { out.textContent = ""; out.appendChild($h("div", "note" + (good ? " good" : ""), text)); }
    go.addEventListener("click", function () {
      var u = name.value.trim(), why = reason.value.trim();
      if (!u) return say("Type the player's Roblox username, user ID or profile link.");
      if (!why) return say("Give a proper reason.");
      go.disabled = true; say("Looking the player up on Roblox…");
      $api("/api/roblox?name=" + encodeURIComponent(u)).then(function (res) {
        go.disabled = false;
        if (!res.ok) return say(res.data.error || "Couldn't look that player up.");
        preview(res.data, kind.value, why);
      }).catch(function () { go.disabled = false; say("Couldn't reach the website."); });
    });

    function preview(p, k, why) {
      out.textContent = "";
      var label = k === "warning" ? "Warning " + (p.warnings + 1) : k === "kick" ? "Kick" : "Ban";
      var box = $h("div", "preview");
      var img = $h("img"); img.alt = "Avatar of " + p.name; if (p.avatar || p.headshot) img.src = p.avatar || p.headshot; box.appendChild(img);
      var d = $h("div"); d.appendChild($h("h3", "", p.name));
      var dl = $h("dl");
      [["Username", p.name], ["User ID", p.id], ["Display name", p.display_name], ["Account created", p.created ? $fmt.day(p.created) : "Unknown"], ["Punishment", label], ["Reason", why]].forEach(function (x) {
        dl.appendChild($h("dt", "", x[0])); dl.appendChild($h("dd", "", x[1]));
      });
      var link = $h("a", "", "Open this account on Roblox to double-check"); link.href = "https://www.roblox.com/users/" + encodeURIComponent(p.id) + "/profile"; link.target = "_blank"; link.rel = "noopener noreferrer";
      dl.appendChild($h("dt", "", "Check")); var dd = $h("dd"); dd.appendChild(link); dl.appendChild(dd);
      d.appendChild(dl); box.appendChild(d);
      out.appendChild($h("p", "", "Preview: this is what will be posted in the moderation log."));
      if (p.banned) out.appendChild($h("div", "note", "Roblox shows this account as banned. Make sure it's the account you mean."));
      out.appendChild($h("p", "", p.by === "id" ? "Found by user ID." : "Found by the exact username. Roblox ignores capital letters in names, so there is only one account with this name. If it's the wrong player, paste their profile link or user ID instead."));
      out.appendChild(box);
      var ok = $h("button", "btn primary small", "Confirm"), cancel = $h("button", "btn small", "Cancel");
      ok.type = cancel.type = "button";
      var r = $h("div", "btnrow"); r.appendChild(ok); r.appendChild(cancel); out.appendChild(r);
      cancel.addEventListener("click", function () { out.textContent = ""; });
      ok.addEventListener("click", function () {
        ok.disabled = cancel.disabled = true;
        $post("/api/moderate", { roblox_id: String(p.id), punishment: k, reason: why }).then(function (res) {
          if (!res.ok) { ok.disabled = cancel.disabled = false; return say(res.data.error || "That didn't work."); }
          say("Sent to the bot…");
          $follow(res.data.id, function (status, message) {
            say(message || (status === "done" ? "Done." : "That failed."), status === "done");
            if (status === "done") { name.value = ""; reason.value = ""; }
          });
        }).catch(function () { ok.disabled = cancel.disabled = false; say("Couldn't reach the website."); });
      });
    }
  }

  // ---------- open tickets ----------
  var CATS = { support: "General Support", report: "Report a Player", appeal: "Appeal", other: "Something Else", partnerships: "Partnerships" };
  function buildTickets(pane) {
    var note = $h("div"), list = $h("div");
    pane.appendChild($h("p", "", "Open tickets in the Discord server. The list is refreshed by the bot every few minutes and after tickets open, get claimed or close."));
    pane.appendChild(note); pane.appendChild(list);
    function say(text, good) { note.textContent = ""; if (text) note.appendChild($h("div", "note" + (good ? " good" : ""), text)); }
    function load() {
      $api("/api/tickets").then(function (res) {
        list.textContent = "";
        if (!res.ok) return list.appendChild($h("div", "alert", "Couldn't load the tickets."));
        if (!res.data.tickets.length) return list.appendChild($h("p", "empty", "No open tickets."));
        res.data.tickets.forEach(function (t) {
          var row = $h("div", "tk-row"), left = $h("div");
          left.appendChild($h("b", "", (CATS[t.category] || t.category) + " \u2013 " + t.user_name));
          left.appendChild($h("div", "meta", "opened " + $fmt.date(t.created_at) + " \u00b7 " + (t.claimed_by ? "claimed by " + t.claimed_by : "unclaimed")));
          var b = $h("button", "btn small", "Close"); b.type = "button";
          row.appendChild(left); row.appendChild(b); list.appendChild(row);
          b.addEventListener("click", function () { closer(row, t, b); });
        });
      }).catch(function () { list.textContent = ""; list.appendChild($h("div", "alert", "Couldn't load the tickets.")); });
    }
    function closer(row, t, btn) {
      btn.hidden = true;
      var why = $h("textarea"); why.maxLength = 1000; why.placeholder = "Why is this ticket being closed?";
      var box = $h("div", "panel"); box.appendChild($field("Reason", why));
      var go = $h("button", "btn primary small", "Close ticket"), no = $h("button", "btn small", "Cancel"); go.type = no.type = "button";
      var r = $h("div", "btnrow"); r.appendChild(go); r.appendChild(no); box.appendChild(r);
      row.appendChild(box);
      no.addEventListener("click", function () { box.remove(); btn.hidden = false; });
      go.addEventListener("click", function () {
        if (!why.value.trim()) return say("Write a reason first.");
        go.disabled = no.disabled = true;
        $post("/api/tickets/close", { channel_id: t.channel_id, reason: why.value }).then(function (res) {
          if (!res.ok) { go.disabled = no.disabled = false; return say(res.data.error || "That didn't work."); }
          say("Sent to the bot…");
          $follow(res.data.id, function (status, message) { say(message || (status === "done" ? "Done." : "That failed."), status === "done"); load(); });
        }).catch(function () { go.disabled = no.disabled = false; say("Couldn't reach the website."); });
      });
    }
    pane.refresh = load;
    load();
  }
})();
